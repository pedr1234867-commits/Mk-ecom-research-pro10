import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
// Imported for its side effect: captures `beforeinstallprompt` before React mounts,
// so the Install App button can always fire the native prompt.
import './utils/pwa';
import './index.css';

/* ---------------------------------------------------------------------------
   Service worker: network-first everywhere (see public/sw.js).

   The old worker served a cached shell, so a fresh Vercel deployment only showed
   up after the user hard-refreshed a few times. Now:
     • the worker is registered with `updateViaCache: 'none'` so sw.js itself is
       never served from the HTTP cache,
     • registration.update() runs on load, every 60s, on tab focus and on
       visibilitychange, so a deploy is noticed within a minute at worst,
     • when the new worker takes control (controllerchange) the app reloads
       itself EXACTLY ONCE — in well under a second, no manual refresh.
--------------------------------------------------------------------------- */
if ('serviceWorker' in navigator) {
  let reloading = false;
  // A brand-new visitor has no controller yet: the first `clients.claim()` fires
  // controllerchange too, and reloading then would be a pointless extra load.
  let hadController = Boolean(navigator.serviceWorker.controller);

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) {
      hadController = true; // first install took control — nothing to refresh
      return;
    }
    if (reloading) return;
    reloading = true;
    // A new deploy is now in control of this tab: paint the latest build immediately.
    window.location.reload();
  });

  /* A deploy can change only the hashed JS bundle (sw.js stays identical), so also watch the
     deployed HTML: if the live index.html points at a different bundle, this tab is stale —
     reload into the new build immediately (once). */
  const myBundle = (document.querySelector('script[type="module"]')?.getAttribute('src') || '').match(
    /assets\/index-[A-Za-z0-9_-]+\.js/
  )?.[0];
  let deployChecked = false;

  const checkForNewDeploy = async () => {
    if (deployChecked || !myBundle) return;
    try {
      const res = await fetch(`/?deploy=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const html = await res.text();
      const liveBundle = html.match(/assets\/index-[A-Za-z0-9_-]+\.js/)?.[0];
      if (liveBundle && liveBundle !== myBundle) {
        deployChecked = true;
        window.location.reload();
      }
    } catch {
      /* offline or the deploy check itself failed — the offline gate handles that */
    }
  };

  const register = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((registration) => {
        const ping = () => registration.update().catch(() => {});
        ping();
        // Fresh deploy? Ask the waiting worker to take over now; controllerchange reloads us.
        const promote = (worker: ServiceWorker | null) => {
          if (worker && navigator.serviceWorker.controller) worker.postMessage('SKIP_WAITING');
        };
        promote(registration.waiting);
        registration.addEventListener('updatefound', () => {
          const worker = registration.installing;
          worker?.addEventListener('statechange', () => {
            if (worker.state === 'installed') promote(worker);
          });
        });
        setInterval(ping, 60_000);
        window.addEventListener('focus', ping);
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') ping();
        });

        // New-deployment watcher: 20s while the tab is open, plus instantly on focus/return.
        // No manual refresh — the tab swaps itself to the new build.
        setInterval(() => void checkForNewDeploy(), 20_000);
        window.addEventListener('focus', () => void checkForNewDeploy());
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') void checkForNewDeploy();
        });
        void checkForNewDeploy();
      })
      .catch(() => {});
  };

  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary sectionName="Mk EcomResearch Pro">
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
