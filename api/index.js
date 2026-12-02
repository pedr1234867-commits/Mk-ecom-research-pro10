/**
 * Vercel serverless entrypoint.
 *
 * The Express app is imported LAZILY inside the handler (not at module top level) so that
 * any initialisation problem returns a readable JSON error instead of an opaque
 * "FUNCTION_INVOCATION_FAILED". This makes production debugging possible from the outside.
 */
let appPromise = null;

async function getApp() {
  if (!appPromise) {
    appPromise = import('../server/index.js').then((mod) => mod.createApp());
  }
  return appPromise;
}

export default async function handler(req, res) {
  try {
    const app = await getApp();
    return app(req, res);
  } catch (err) {
    // Reset so the next invocation retries a clean boot
    appPromise = null;
    const message = String(err?.message || err || 'unknown error');
    console.error('[serverless-boot-failed]', message, err?.stack?.split('\n').slice(0, 5).join(' | '));

    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(
      JSON.stringify({
        degraded: true,
        error: 'server_boot_failed',
        message,
        hint: 'Check that server/data/*.js and server/data/*.json are deployed (gitignore must not exclude them).',
        time: new Date().toISOString(),
      })
    );
  }
}
