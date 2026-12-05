/**
 * Vercel serverless entrypoint.
 *
 * IMPORTANT: these imports are STATIC on purpose. Vercel's file tracer (@vercel/nft) only
 * bundles what it can see statically — a fully dynamic `import()` of the server tree left
 * `server/data/*` out of the deployment, which crashed the function in production with
 * "Cannot find module '/var/task/server/data/catalog.js'".
 */
import { createApp } from '../server/index.js';
import './_data/catalog.js';
import './_data/seedCatalog.js';

// Vercel: keep the function alive long enough for ScraperAPI to return a full Amazon page.
// (vercel.json carries the same value; exporting it here makes it explicit on the route.)
export const maxDuration = 60;

let app = null;

export default function handler(req, res) {
  try {
    if (!app) app = createApp();
    return app(req, res);
  } catch (err) {
    app = null;
    const message = String(err?.message || err || 'unknown error');
    console.error('[serverless-boot-failed]', message);

    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(
      JSON.stringify({
        degraded: true,
        error: 'server_boot_failed',
        message,
        time: new Date().toISOString(),
      })
    );
  }
}
