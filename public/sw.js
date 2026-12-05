/* Mk EcomResearch Pro — PURE NETWORK-FIRST service worker.
 *
 * Rules (deliberately strict — this app is live data only):
 *  - Every HTML navigation, JS/CSS bundle and /api/** call goes to the NETWORK first.
 *    A cached HTML/JS/API response is NEVER served while the network can answer, so a
 *    new Vercel deployment is picked up on the very next load instead of after a
 *    hard refresh. When the network fails we do NOT fall back to a stale app shell:
 *    we return an explicit "No Internet Connection" document.
 *  - Images / icons / fonts may fall back to cache (they are not code and never change
 *    behaviour), which keeps the UI crisp on a flaky connection.
 *  - install → self.skipWaiting() and activate → clients.claim() run immediately, so a
 *    brand-new deploy takes control of open tabs within a second; the page reacts to
 *    `controllerchange` by reloading itself once.
 */
const SW_VERSION = 'mk-ecompro-v4';
const ASSET_CACHE = `${SW_VERSION}-assets`;

/** Only pictures + fonts are allowed to come from cache when the network is down. */
const CACHEABLE_ASSET = /\.(?:png|jpg|jpeg|webp|gif|svg|ico|woff2?|ttf)$/i;

const OFFLINE_DOC = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0B0F14"><title>No Internet Connection — Mk EcomResearch Pro</title>
<style>
  html,body{margin:0;height:100%;background:#0B0F14;color:#E2E8F0;
    font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
  .wrap{min-height:100%;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box}
  .card{max-width:420px;width:100%;text-align:center;border:1px solid #1E293B;background:#0F1620;
    border-radius:20px;padding:28px 22px;box-shadow:0 24px 60px rgba(0,0,0,.55)}
  .badge{width:56px;height:56px;border-radius:16px;margin:0 auto 14px;display:flex;align-items:center;
    justify-content:center;background:rgba(244,63,94,.14);border:1px solid rgba(244,63,94,.4);color:#FB7185;font-size:26px}
  h1{font-size:18px;line-height:1.25;margin:0 0 8px;font-weight:800;letter-spacing:-.01em}
  p{font-size:13px;line-height:1.5;color:#94A3B8;margin:0 0 18px}
  button{width:100%;border:0;border-radius:12px;padding:12px 16px;background:#10B981;color:#04120C;
    font-size:14px;font-weight:800;cursor:pointer}
  button:active{background:#34D399}
  .hint{margin-top:12px;font-size:11px;color:#64748B}
</style></head>
<body><div class="wrap"><div class="card">
  <div class="badge">⚡</div>
  <h1>No Internet Connection</h1>
  <p>Please connect to the internet to load live Amazon &amp; Shopify data.</p>
  <button onclick="location.reload()">Retry</button>
  <div class="hint">Mk EcomResearch Pro never shows offline copies of live prices.</div>
</div></div>
<script>
  // Reconnect → reload automatically, no tapping required.
  window.addEventListener('online', function(){ location.reload(); });
</script>
</body></html>`;

self.addEventListener('install', (event) => {
  // Take over immediately — no precache wait, no stale shell.
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => !key.startsWith(SW_VERSION)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

function offlineDocument() {
  return new Response(OFFLINE_DOC, {
    status: 503,
    statusText: 'Offline',
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // API, auth, cross-origin and the worker itself: straight to the network, never cached.
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname === '/sw.js') return;

  // Anything that can carry the app shell or app code → network, and only the network.
  const isDocument = request.mode === 'navigate' || request.destination === 'document';
  const isCode = ['script', 'style', 'worker'].includes(request.destination) || /\.(?:js|css)$/i.test(url.pathname);

  if (isDocument || isCode) {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((response) => response)
        .catch(() => (isDocument ? offlineDocument() : Response.error()))
    );
    return;
  }

  // Images / icons / fonts: network first, cached copy only when the network fails.
  if (CACHEABLE_ASSET.test(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(ASSET_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || Response.error())
    );
  }
});

// The page can force an immediate takeover after a deploy.
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
