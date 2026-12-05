import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { createApp } from '../server/index.js';
import { verifyOwnerPassword, ownerPasswordConfigured } from '../server/security.js';
import { createRateLimiter, getRateLimitBuckets } from '../server/rateLimit.js';

process.env.OWNER_PASSWORD = process.env.OWNER_PASSWORD || 'Muhammd 3610';

async function withServer(fn) {
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    return await fn(base, server);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('SECURITY 1: Owner/VIP password is verified SERVER-SIDE against the OWNER_PASSWORD env var', () => {
  assert.equal(ownerPasswordConfigured(), true);
  assert.equal(verifyOwnerPassword('Muhammd 3610', null), true);
  assert.equal(verifyOwnerPassword('  muhammd   3610 ', null), true);
  assert.equal(verifyOwnerPassword('Muhammad 3610', null), true, 'autocorrect-tolerant');
  assert.equal(verifyOwnerPassword('wrong-password', null), false);
  assert.equal(verifyOwnerPassword('', null), false);
});

test('SECURITY 2: No secrets are bundled into the frontend build', () => {
  const distDir = path.resolve(process.cwd(), 'dist/assets');
  const ownerPassword = process.env.OWNER_PASSWORD;
  if (!fs.existsSync(distDir)) {
    assert.ok(true, 'dist not built — skipping bundle scan');
    return;
  }
  const bundles = fs.readdirSync(distDir).filter((f) => f.endsWith('.js'));
  for (const file of bundles) {
    const code = fs.readFileSync(path.join(distDir, file), 'utf-8');
    assert.equal(code.includes(ownerPassword), false, `Owner password leaked into ${file}`);
    assert.equal(/SCRAPERAPI_KEY_[123]/.test(code), false, `ScraperAPI env name leaked into ${file}`);
  }
});

test('SECURITY 3: Public visitors only receive 5 cards per platform (strict server-side paywall)', async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/catalog?platform=all&includeLive=false`, {
      headers: { 'x-client-id': 'public-paywall-test' },
    });
    const data = await res.json();
    const amazon = data.items.filter((i) => i.platform === 'amazon').length;
    const shopify = data.items.filter((i) => i.platform === 'shopify').length;
    assert.ok(amazon <= 5, `amazon cards leaked: ${amazon}`);
    assert.ok(shopify <= 5, `shopify cards leaked: ${shopify}`);
    assert.equal(data.freeCardsLimit, 5);
    assert.equal(data.freePlanLocked, true);
    assert.ok(data.lockedCount > 0, 'lockedCount must report hidden products');
    assert.ok(data.total > data.items.length, 'full catalog is not sent to public users');
  });
});

test('SECURITY 4: VIP unlock (server-verified password) reveals the full catalog to that device only', async () => {
  await withServer(async (base) => {
    const cid = 'vip-device-test';
    const wrong = await fetch(`${base}/api/vip/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-client-id': cid },
      body: JSON.stringify({ password: 'not-the-password' }),
    });
    assert.equal(wrong.status, 401);

    const right = await fetch(`${base}/api/vip/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-client-id': cid },
      body: JSON.stringify({ password: process.env.OWNER_PASSWORD }),
    });
    const rightData = await right.json();
    assert.equal(rightData.verified, true);
    assert.equal(rightData.vipMode, true);

    const me = await fetch(`${base}/api/auth/me`, { headers: { 'x-client-id': cid } }).then((r) => r.json());
    assert.equal(me.isAdmin, true);
    // Tier 1 = Master Owner: the owner device resolves to the top tier ('owner'), never 'free'
    assert.ok(['owner', 'pro_plus', 'pro'].includes(me.effectivePlan), `owner device must be privileged, got ${me.effectivePlan}`);
    assert.equal(me.tier, 'owner');
    assert.equal(me.entitlements.csv, true);
    assert.equal(me.entitlements.settings, true);

    const full = await fetch(`${base}/api/catalog?platform=all&includeLive=false`, {
      headers: { 'x-client-id': cid },
    }).then((r) => r.json());
    assert.equal(full.freePlanLocked, false);
    assert.equal(full.lockedCount, 0);
    assert.ok(full.items.length > 10, 'VIP device must receive the full database');

    // A different device stays locked
    const other = await fetch(`${base}/api/catalog?platform=all&includeLive=false`, {
      headers: { 'x-client-id': 'other-public-device' },
    }).then((r) => r.json());
    assert.equal(other.freePlanLocked, true);
  });
});

test('SECURITY 5: Rate limiter blocks brute-force / credit-draining bursts with HTTP 429', async () => {
  await withServer(async (base) => {
    const statuses = [];
    for (let i = 0; i < 15; i++) {
      const res = await fetch(`${base}/api/vip/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-client-id': 'brute-force-device' },
        body: JSON.stringify({ password: `guess-${i}` }),
      });
      statuses.push(res.status);
      if (res.status === 429) break;
    }
    assert.ok(statuses.includes(429), `expected a 429 in ${statuses.join(',')}`);
  });

  // Unit-level check of the limiter itself
  const limiter = createRateLimiter({ windowMs: 60_000, max: 2, name: 'unit' });
  const makeRes = () => {
    const res = {
      statusCode: 200,
      headers: {},
      body: null,
      setHeader(k, v) {
        this.headers[k] = v;
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      },
    };
    return res;
  };
  const req = { headers: {}, ip: '10.9.9.9' };
  const results = [];
  for (let i = 0; i < 4; i++) {
    const res = makeRes();
    limiter(req, res, () => results.push('next'));
    results.push(res.statusCode);
  }
  assert.deepEqual(results, ['next', 200, 'next', 200, 429, 429]);
});

test('SECURITY 6: Admin-only routes reject public visitors (Sync Categories Live is owner-only)', async () => {
  await withServer(async (base) => {
    const publicRes = await fetch(`${base}/api/amazon/sync-categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-client-id': 'random-public-user' },
      body: JSON.stringify({}),
    });
    assert.equal(publicRes.status, 403);

    const meta = await fetch(`${base}/api/meta`).then((r) => r.json());
    assert.equal(meta.security.serverKeysOnly, true);
    assert.equal(meta.security.freeCardsLimit, 5);
    assert.equal(JSON.stringify(meta).includes(process.env.OWNER_PASSWORD), false, 'password must never be in /api/meta');
    assert.equal(JSON.stringify(meta.settings).toLowerCase().includes('scraperapi_key'), false, 'raw key names must not be exposed');
  });
});

// ==================== 3-TIER ACCESS CONTROL ====================
process.env.ALLOW_IP_OWNER_SESSIONS = 'false';

import { ENTITLEMENTS } from '../server/index.js';

test('TIERS: public visitor is Tier 3 (5 products, 3 live searches, no settings, no CSV)', () => {
  const free = ENTITLEMENTS.free;
  assert.equal(free.products, 5);
  assert.equal(free.liveSearches, 3);
  assert.equal(free.saved, 5);
  assert.equal(free.compare, 2);
  assert.equal(free.settings, false, 'public visitors must never reach Settings & APIs');
  assert.equal(free.admin, false);
  assert.equal(free.csv, false);
  assert.equal(free.autoProfit, false);
});

test('TIERS: Friend VIP gets products + calculator but NEVER settings, admin or CSV export', () => {
  const friend = ENTITLEMENTS.friend;
  assert.equal(friend.products, -1, 'full product access');
  assert.equal(friend.autoProfit, true, 'full calculator access');
  assert.equal(friend.settings, false, 'Friend VIP must not see Settings & APIs');
  assert.equal(friend.admin, false, 'Friend VIP must not reach the Owner console');
  assert.equal(friend.csv, false, 'Friend VIP must not bulk-export');
  assert.equal(friend.compare, 4);
});

test('TIERS: Pro ($19) is manual-only (30 searches, 50 saved, 3 compare, no CSV, no auto profit)', () => {
  const pro = ENTITLEMENTS.pro;
  assert.equal(pro.liveSearches, 30);
  assert.equal(pro.saved, 50);
  assert.equal(pro.compare, 3);
  assert.equal(pro.csv, false);
  assert.equal(pro.autoProfit, false, 'automatic profit stays a Pro Plus feature');
  assert.equal(pro.products, -1);
});

test('TIERS: Pro Plus ($39) unlocks automatic profit, CSV, unlimited search & saved', () => {
  const plus = ENTITLEMENTS.pro_plus;
  assert.equal(plus.csv, true);
  assert.equal(plus.autoProfit, true);
  assert.equal(plus.liveSearches, -1);
  assert.equal(plus.saved, -1);
  assert.equal(plus.compare, 4);
  // Owner is a strict superset of every tier
  const owner = ENTITLEMENTS.owner;
  for (const key of ['csv', 'settings', 'admin', 'autoProfit', 'blackbox']) {
    assert.equal(owner[key], true, `owner must keep ${key}`);
  }
});

test('TIERS: invite codes are plan-prefixed FRIEND- / PRO- / PROPLUS- and carry their tier', () => {
  const server = fs.readFileSync(new URL('../server/index.js', import.meta.url), 'utf8');
  assert.ok(/prefix: 'FRIEND'/.test(server), 'friend codes are FRIEND- prefixed');
  assert.ok(/prefix: 'PRO'/.test(server), 'pro codes are PRO- prefixed');
  assert.ok(/prefix: 'PROPLUS'/.test(server), 'pro plus codes are PROPLUS- prefixed');
  assert.ok(/plan: entry\.plan \|\| 'friend'/.test(server), 'redeeming stores the code\'s tier on the pass');
  const settings = fs.readFileSync(new URL('../src/components/SettingsView.tsx', import.meta.url), 'utf8');
  assert.ok(/invitePlan/.test(settings), 'the owner console must expose the invite plan');
  assert.ok(/opt\.key/.test(settings) && /setInvitePlan\(opt\.key\)/.test(settings), 'all three code types are selectable');
  assert.ok(/plan: invitePlan/.test(settings), 'the chosen plan is sent with the request');
});

test('SEARCH: any keyword hits the live endpoint when cached matches are thin, and saves the pull', () => {
  const app = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.ok(/handleUniversalSearch/.test(app), 'the search bar must use the universal handler');
  assert.ok(/'\/api\/search\/live'/.test(app), 'the client must call the live search endpoint');
  assert.ok(/cachedMatches\.length >= LIVE_RESULT_TARGET/.test(app), 'only a full page of cached matches short-circuits the live pull');
  assert.ok(/const LIVE_RESULT_TARGET = 20/.test(app), 'the target is a full 20-product page, not a handful');
  const server = fs.readFileSync(new URL('../server/index.js', import.meta.url), 'utf8');
  assert.ok(/app\.post\('\/api\/search\/live'/.test(server), 'the endpoint must exist');
  assert.ok(/const MIN_MATCHES = 6/.test(server), 'live pull triggers under 6 cached matches');
  assert.ok(/saveProductOverride\(enriched\)/.test(server), 'fresh pulls are persisted to the database');
});

test('OWNER CONSOLE INVISIBLE: Settings/Owner entries are gated behind the secret owner mode only', () => {
  const app = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  // secret entry points
  assert.ok(/mkadmin/.test(app), 'the secret URL flag survives');
  assert.ok(/Control\+Shift\+M|ctrl\+shift\+m/i.test(app), 'the desktop shortcut exists');
  // every Settings entry is gated on Owner Mode (a verified Master Owner unlock)
  const gated = app.match(/ownerModeActive/g) || [];
  assert.ok(gated.length >= 4, `navbar, sidebar, mobile drawer and the route must all be gated (found ${gated.length})`);
  assert.ok(/const ownerModeActive = isAdminUnlocked;/.test(app), 'Owner Mode is the single source of truth');
  assert.ok(/tab === 'settings' && ownerModeActive/.test(app), 'the console route itself is gated');
  assert.ok(!/secretOwnerMode && ent\?\.settings/.test(app), 'an entitlement flag alone must never expose the console');
  assert.ok(!/\{!isPro \? \(\s*<button[\s\S]{0,200}setTab\('settings'\)/.test(app), 'no ungated Settings entry');
  // no public owner affordances left in the visitor-facing modals
  for (const f of ['../src/components/UpgradeModal.tsx', '../src/components/AuthModal.tsx']) {
    const src = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
    assert.ok(!/Site Owner\?|Owner Free Access|Unlock Free Forever|Owner Admin Console/.test(src), `${f} must not mention owner access`);
  }
  const vip = fs.readFileSync(new URL('../src/components/VipAccessModal.tsx', import.meta.url), 'utf8');
  assert.ok(!/Owner Password|Owner PIN/.test(vip), 'the VIP modal is invite-code only');
  assert.ok(/VIP invite code/.test(vip), 'the invite code field stays');
});

test('FRIEND ENTRY: the upgrade modal links to a plain "Have an Invite Code?" tab', () => {
  const up = fs.readFileSync(new URL('../src/components/UpgradeModal.tsx', import.meta.url), 'utf8');
  assert.ok(/onOpenInvite/.test(up) && /Have an Invite Code\?/.test(up), 'the upgrade modal offers the invite code tab');
  const app = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.ok(/onOpenInvite=\{\(\) => \{[\s\S]{0,120}setVipModalOpen\(true\)/.test(app), 'it opens the invite modal');
});

test('OWNER CODES: creating a code without a label works (no TDZ crash) and is plan-prefixed', async () => {
  // earlier brute-force tests intentionally exhaust the strict /api/admin window — clear it
  for (const key of [...getRateLimitBuckets().keys()]) {
    if (key.startsWith('secret:') || key.startsWith('api:')) getRateLimitBuckets().delete(key);
  }
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/admin/invite-codes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-pin': 'Muhammd 3610' },
      body: JSON.stringify({ plan: 'friend', days: 30, maxUses: 2 }),
    });
    const data = await res.json();
    assert.equal(res.status, 200, `expected 200, got ${res.status} ${JSON.stringify(data)}`);
    assert.equal(data.created, true);
    assert.match(String(data.code?.code || ''), /^FRIEND-/, 'the generated code carries the FRIEND prefix');
    assert.equal(data.code.plan, 'friend');
    assert.equal(data.code.label, 'Invite', 'the fallback label is applied');
  });
});

test('CONSOLE GATE: Settings & APIs appear only in verified Owner Mode, never for the public', () => {
  const app = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.ok(/const ownerModeActive = isAdminUnlocked;/.test(app), 'Owner Mode flag exists');
  assert.ok(/const \[isAdminUnlocked, setIsAdminUnlocked\] = useState<boolean>\(\(\) => Boolean\(getOwnerPin\(\)\)\)/.test(app),
    'Owner Mode comes from a previously verified PIN (never from a plain visit)');
  assert.ok(/const unlockConsole = useCallback/.test(app), 'there is a single unlock entry point');
  assert.ok(/open=\{secretOwnerMode && ownerUnlockOpen && !ownerModeActive\}/.test(app), 'the password box shows while Owner Mode is off');
  assert.ok(/if \(!ownerModeActive && tab === 'settings'\) setTab\('dashboard'\)/.test(app), 'the settings route is dropped without Owner Mode');
  assert.ok(/ownerSessionUnlocked=\{ownerModeActive\}/.test(app), 'the console content follows the same gate');
  // the Settings button sits directly under the Owner · Unlimited row (sidebar + drawer)
  const sidebarBlock = app.slice(app.indexOf('Settings &amp; APIs'), app.indexOf('Settings &amp; APIs') + 400);
  assert.ok(sidebarBlock.length > 0, 'the Settings & APIs label exists');
  assert.ok((app.match(/\{ownerModeActive && \(/g) || []).length >= 3, 'navbar, sidebar and drawer entries are gated');

  const modal = fs.readFileSync(new URL('../src/components/OwnerUnlockModal.tsx', import.meta.url), 'utf8');
  assert.ok(/verifyOwnerPin\(cleanPin\)/.test(modal), 'the password is verified on the server first');
  assert.ok(/if \(res\.ok\) \{[\s\S]{0,80}finish\(cleanPin\)/.test(modal), 'onUnlocked fires only for a verified response');
});
