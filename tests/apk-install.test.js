/**
 * TASK 36 — Direct signed Android APK install, with iOS/desktop PWA left untouched.
 *
 * Guards the contract:
 *   1. Android tap → instant .apk download + the exact confirmation banner text.
 *   2. The Install modal always carries a one-tap "Download Android APK (2.3 MB)" button.
 *   3. A missing APK can never produce a broken download (the SPA rewrite answers 200 + HTML).
 *   4. iPhone/iPad Share Sheet and Windows/Mac/desktop PWA install keep working.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const apk = () => read('src/utils/apk.ts');
const pwa = () => read('src/utils/pwa.ts');
const toast = () => read('src/components/InstallToast.tsx');
const modal = () => read('src/components/InstallInstructionsModal.tsx');
const button = () => read('src/components/InstallAppButton.tsx');
const banner = () => read('src/components/InstallBanner.tsx');

test('T36 1 — APK metadata: file name, 2.3 MB label and the exact banner copy', () => {
  const src = apk();
  assert.match(src, /export const APK_FILE_NAME = 'MkEcomPro\.apk'/, 'official file name');
  assert.match(src, /export const APK_SIZE_LABEL = '2\.3 MB'/, 'size shown in the UI');
  assert.match(
    src,
    /APK_DOWNLOAD_MESSAGE = `Downloading \$\{APK_FILE_NAME\} \(\$\{APK_SIZE_LABEL\}\)… Tap Open when finished to install!`/,
    'the confirmation copy required by the spec',
  ); 
  // rendered copy resolves to: "Downloading MkEcomPro.apk (2.3 MB)… Tap Open when finished to install!"
});

test('T36 2 — APK URL is configurable and defaults to /downloads/MkEcomPro.apk', () => {
  const src = apk();
  assert.match(src, /VITE_APK_URL/, 'Vercel env override supported (GitHub release asset / CDN)');
  assert.match(src, /return trimmed \|\| '\/downloads\/MkEcomPro\.apk'/, 'same-origin default');
});

test('T36 3 — Android is detected and downloads in ONE tap, before any PWA prompt', () => {
  const src = apk();
  assert.match(src, /export const isAndroidDevice = \(\): boolean =>\s*\n?\s*typeof navigator !== 'undefined' && \/Android\/i\.test\(navigator\.userAgent \|\| ''\)/);

  const flow = pwa();
  assert.match(flow, /import \{ isAndroidDevice, isApkAvailable, startApkDownload \} from '\.\/apk'/, 'pwa.ts reuses the APK helpers');
  assert.match(flow, /android-apk/, 'Android is its own platform');
  assert.match(flow, /export type InstallFlowResult = 'installed' \| 'dismissed' \| 'shared' \| 'apk' \| 'fallback'/);

  // the Android branch must come before the Share-Sheet / beforeinstallprompt branches
  const androidAt = flow.indexOf("if (platform === 'android-apk')");
  const shareAt = flow.indexOf("if (platform === 'ios-safari' || platform === 'mac-safari')");
  const promptAt = flow.indexOf('if (!(await waitForPrompt()))');
  assert.ok(androidAt > 0, 'Android branch exists');
  assert.ok(androidAt < shareAt, 'Android APK is tried before the Share Sheet');
  assert.ok(androidAt < promptAt, 'Android APK is tried before beforeinstallprompt');
  assert.match(flow, /if \(ready && startApkDownload\(\)\) return 'apk'/, 'one tap → download → apk result');
});

test('T36 4 — every Install App surface shows the APK confirmation banner', () => {
  const t = toast();
  assert.match(t, /export type InstallToastKind = 'shared' \| 'fallback' \| 'installed' \| 'apk' \| null/);
  assert.match(t, /kind === 'apk'\s*\n\s*\? APK_DOWNLOAD_MESSAGE/, 'the banner text is the APK message');
  assert.match(t, /data-install-toast=\{kind\}/, 'testable handle');
  assert.match(t, /onMore/, 'secondary "Install options" action exists');

  for (const [name, src] of [
    ['InstallAppButton', button()],
    ['InstallBanner', banner()],
  ]) {
    assert.match(src, /result === 'apk'/, `${name} handles the apk result`);
    assert.match(src, /setToast\('apk'\)/, `${name} shows the apk banner`);
  }
});

test('T36 5 — the Install modal has a prominent one-tap APK button', () => {
  const m = modal();
  assert.match(m, /data-apk-download="true"/, 'modal APK button is addressable');
  assert.match(m, /Download Android APK \(\$\{APK_SIZE_LABEL\}\)/, 'exact button label ("Download Android APK (2.3 MB)")');
  assert.match(m, /onClick=\{handleApkDownload\}/, 'one tap downloads');
  assert.match(m, /Mi Browser, Chrome, WhatsApp, Samsung Internet/, 'covers the in-app browsers named in the spec');
  assert.match(m, /data-apk-missing="true"/, 'honest fallback when the APK is not published yet');
  assert.match(m, /const isAndroid = isAndroidDevice\(\)/, 'Android users get the APK-first headline');
});

test('T36 6 — a missing APK never becomes a broken download', () => {
  const src = apk();
  assert.match(src, /method: 'HEAD'/, 'availability is probed');
  assert.match(src, /contentType\.includes\('text\/html'\)/, 'the SPA rewrite 200 + index.html is rejected');
  assert.match(src, /contentLength > 0 && contentLength < 50_000/, 'tiny placeholder files are rejected');
  assert.match(src, /android\.package-archive|octet-stream/, 'only real binary types pass');
  assert.match(src, /link\.download = APK_FILE_NAME/, 'download attribute keeps the browser on the page');
  assert.match(src, /isCustomApkHost\(url\)\) link\.target = '_blank'/, 'cross-origin release links open safely');
});

test('T36 7 — iPhone/iPad and Windows/Mac install paths are untouched', () => {
  const flow = pwa();
  assert.match(flow, /await nav\.share\(\{/, 'iOS Share Sheet still opens natively');
  assert.match(flow, /title: 'Mk EcomResearch Pro'/, 'share payload unchanged');
  assert.match(flow, /if \(!\(await waitForPrompt\(\)\)\) return 'fallback'/, 'desktop still uses beforeinstallprompt');
  assert.match(flow, /const \{ outcome \} = await promptInstall\(\)/, 'desktop native prompt still fires');

  const btn = button();
  assert.match(btn, /platform === 'ios-safari'\s*\?\s*'iPhone · Share → Home Screen'/, 'iOS hint kept');
  assert.match(btn, /platform === 'mac-safari'[\s\S]{0,80}'Mac · Share → Add to Dock'/, 'Mac hint kept');
  assert.match(btn, /setModalOpen\(true\)/, 'fallback opens the modal with the APK link');
});

test('T36 8 — Vercel serves the APK with the Android package mime type', () => {
  const vercel = JSON.parse(read('vercel.json'));
  const rule = (vercel.headers || []).find((h) => /downloads.*apk/.test(h.source));
  assert.ok(rule, 'a header rule exists for /downloads/*.apk');
  const map = Object.fromEntries(rule.headers.map((h) => [h.key, h.value]));
  assert.equal(map['Content-Type'], 'application/vnd.android.package-archive');
  assert.match(map['Content-Disposition'], /attachment; filename="MkEcomPro\.apk"/);
});

test('T36 9 — the deployed folder for the APK exists in the repo', () => {
  const dir = path.join(ROOT, 'public', 'downloads');
  assert.ok(fs.existsSync(dir), 'public/downloads/ must exist so the build copies it to /downloads/');
  assert.ok(fs.existsSync(path.join(dir, 'README.txt')), 'with a note explaining where the signed APK goes');
});
