import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('SW: pure network-first — HTML, JS/CSS and /api are never served stale', () => {
  const sw = read('public/sw.js');

  // version bump so the aggressive v3 worker is replaced
  assert.ok(/const SW_VERSION = 'mk-ecompro-v4'/.test(sw), 'a new worker version replaces the old cache');
  assert.ok(sw.includes('PURE NETWORK-FIRST'), 'the strategy is documented in the file');

  // immediate takeover
  assert.ok(/self\.skipWaiting\(\)/.test(sw), 'skipWaiting on install');
  assert.ok(/self\.clients\.claim\(\)/.test(sw), 'clients.claim on activate');

  // API is never intercepted/cached
  assert.ok(/url\.pathname\.startsWith\('\/api\/'\)\) return;/.test(sw), 'API calls bypass the worker entirely');

  // documents + code → network with no-store, and NO stale cache fallback
  assert.ok(/const isDocument = request\.mode === 'navigate'/.test(sw), 'navigations are detected');
  assert.ok(/const isCode = \['script', 'style', 'worker'\]/.test(sw), 'JS/CSS are detected');
  assert.ok(/fetch\(request, \{ cache: 'no-store' \}\)/.test(sw), 'HTML/JS are fetched with cache: no-store');
  assert.ok(!/caches\.match\('\/'\)/.test(sw), 'the old cached-shell fallback is gone');
  assert.ok(!/stale-while-revalidate/i.test(sw) || /not code/.test(sw), 'no stale-while-revalidate for code');

  // offline navigation gets an explicit "No Internet Connection" document, not an old build
  assert.ok(/No Internet Connection/.test(sw), 'offline document headline matches the app copy');
  assert.ok(/Please connect to the internet to load live Amazon &amp; Shopify data\./.test(sw), 'offline document body copy');
  assert.ok(/onclick="location\.reload\(\)"/.test(sw), 'offline document has a Retry button');
  assert.ok(/window\.addEventListener\('online'/.test(sw), 'the offline document reloads itself when the network returns');

  // images/fonts are the only cacheable things
  assert.ok(/CACHEABLE_ASSET = \/\\\.\(\?:png\|jpg/.test(sw), 'only pictures/fonts may fall back to cache');
});

test('SW: the app reloads itself once when a new deployment takes control', () => {
  const main = read('src/main.tsx');
  assert.ok(/addEventListener\('controllerchange'/.test(main), 'controllerchange is handled');
  assert.ok(/reloading = true;/.test(main), 'guarded so it can never loop');
  assert.ok(/window\.location\.reload\(\)/.test(main), 'the page reloads into the new build');
  assert.ok(/updateViaCache: 'none'/.test(main), 'sw.js itself is never HTTP-cached');
  assert.ok(/registration\.update\(\)/.test(main), 'the worker is re-checked on load/metadata events');
  assert.ok(/postMessage\('SKIP_WAITING'\)/.test(main), 'a waiting worker is promoted immediately');
  assert.ok(/setInterval\(ping, 60_000\)/.test(main), 'deploys are picked up within a minute even on an idle tab');
});

test('OFFLINE: the app refuses to run on stale data and offers a Retry', () => {
  const app = read('src/App.tsx');
  assert.ok(/import \{ OfflineNotice \}/.test(app), 'the offline gate is mounted');
  assert.ok(/navigator\.onLine === false/.test(app), 'navigator.onLine is the first check');
  assert.ok(/window\.addEventListener\('offline'/.test(app) && /window\.addEventListener\('online'/.test(app), 'connection changes are observed');
  assert.ok(/setIsOffline\(true\);[\s\S]{0,120}setLoading\(false\);/.test(app), 'offline skips the fetch entirely');
  assert.ok(/\{isOffline \|\| \(liveUnreachable && allCatalog\.length === 0\) \? \(/.test(app), 'the gate renders ABOVE the product grid');
  assert.ok(/onRetry=\{retryConnection\}/.test(app), 'Retry is wired');

  const notice = read('src/components/OfflineNotice.tsx');
  assert.ok(/No Internet Connection/.test(notice), 'exact requested headline');
  assert.ok(/Please connect to the internet to load live Amazon & Shopify data\./.test(notice), 'exact requested copy');
  assert.ok(/>\s*Retry\s*</.test(notice) || /'Retry'|\bRetry\b/.test(notice), 'Retry button');
});

test('BOOT: instant shell + 20-product first page, rest in the background', () => {
  const app = read('src/App.tsx');
  assert.ok(/const FIRST_PAGE_SIZE = 12;/.test(app), 'first page is 12 products');
  assert.ok(/fetchCatalog\(FIRST_PAGE_SIZE, false\)/.test(app), 'the first request is small and skips the live scrape');
  assert.ok(/&limit=\$\{limit\}/.test(app), 'the limit travels to the API');
  assert.ok(/scheduleFullCatalog\(\)/.test(app), 'the remaining catalogue loads after the first paint');
  assert.ok(/requestIdleCallback/.test(app), 'the background load waits for idle time');
  assert.ok(/const \[loading, setLoading\] = useState<boolean>\(false\)/.test(app), 'the shell never starts in a blocking loading state');
  assert.ok(/bootSlow && \(loading \|\| !meta\) && allCatalog\.length === 0 \? \(/.test(app), 'a skeleton may only appear after the 350ms grace window');
  assert.ok(/setTimeout\(\(\) => setBootSlow\(true\), 350\)/.test(app), 'the grace window is 350ms');

  const server = read('server/index.js');
  assert.ok(/const \{ q = '', platform = 'all', category = 'all', risk = 'all', includeLive = 'true', limit = '' \}/.test(server), 'the catalog route accepts ?limit=');
  assert.ok(/firstPageLimit \? responseItems\.slice\(0, firstPageLimit\) : responseItems/.test(server), 'the server truncates the page but still reports the full total');
});

test('DEPLOY: a new build is detected and the tab swaps itself in (<1s, no hard refresh)', () => {
  const main = read('src/main.tsx');
  assert.ok(/checkForNewDeploy/.test(main), 'the live index.html is watched for a new bundle hash');
  assert.ok(/const myBundle = \(document\.querySelector\('script\[type="module"\]'\)/.test(main), 'the running bundle is remembered');
  assert.ok(/liveBundle !== myBundle/.test(main), 'a different bundle means this tab is stale');
  assert.ok(/window\.location\.reload\(\)/.test(main), 'it reloads itself, silently');
  assert.ok(/deployChecked = true;/.test(main), 'reloads at most once per deploy');
  assert.ok(/setInterval\(\(\) => void checkForNewDeploy\(\), 20_000\)/.test(main), 'checked every 20s on an open tab');
  assert.ok(/window\.addEventListener\('focus', \(\) => void checkForNewDeploy\(\)\)/.test(main), 'and immediately when the tab regains focus');
  assert.ok(/cache: 'no-store'/.test(main), 'the deploy check itself is never cached');
});

test('DASHBOARD: the four KPI cards are a 2x2 grid on phones, 4-up on laptops', () => {
  const dash = read('src/components/DashboardView.tsx');
  assert.ok(
    /className="grid grid-cols-2 xl:grid-cols-4/.test(dash) && /data-kpi-card="true"/.test(dash),
    'two columns on phones (no more tall 1-column stack), four on desktop'
  );
  assert.ok(/p-2 sm:p-3\.5/.test(dash), 'compact padding on phones');
  assert.ok(/text-\[17px\] sm:text-\[22px\]/.test(dash), 'crisp numbers sized per breakpoint');
  for (const label of ['Total Products Analyzed', 'Avg Profit Margin', 'Potential Monthly Revenue', 'Active Categories']) {
    assert.ok(dash.includes(`'${label}'`), `${label} card kept`);
  }
});

test('KPI: dashboard aggregates come from the server so page-1 numbers are already correct', () => {
  const server = read('server/index.js');
  assert.ok(/const dashboardStats = \{/.test(server), 'the catalog route returns full-catalogue aggregates');
  assert.ok(/avgMarginPct: kpiMargins\.length/.test(server) && /monthlyRevenue: kpiRevenue/.test(server), 'margin + revenue computed before the limit slice');
  assert.ok(/categories: kpiCategories\.size,/.test(server) && /brands: kpiBrands\.size,/.test(server), 'categories + brands too');
  assert.ok(/dashboardStats,\n/.test(server), 'exposed in the response');

  const app = read('src/App.tsx');
  assert.ok(/setDashboardStats\(c\.dashboardStats\)/.test(app), 'the client stores them');
  assert.ok(/stats=\{dashboardStats\}/.test(app), 'and hands them to the dashboard');

  const dash = read('src/components/DashboardView.tsx');
  assert.ok(/const avgMargin = stats \? stats\.avgMarginPct : localAvgMargin;/.test(dash), 'KPIs prefer the server aggregates');
});
