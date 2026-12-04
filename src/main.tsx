import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
// Imported for its side effect: captures `beforeinstallprompt` before React mounts,
// so the Install App button can always fire the native prompt.
import './utils/pwa';
import './index.css';

// Register the lightweight service worker (makes the app installable + offline shell).
if ('serviceWorker' in navigator) {
  const register = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        // Pick up a new deploy without requiring a hard refresh.
        registration.addEventListener('updatefound', () => {
          const worker = registration.installing;
          worker?.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              worker.postMessage('SKIP_WAITING');
            }
          });
        });
        registration.update().catch(() => {});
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
