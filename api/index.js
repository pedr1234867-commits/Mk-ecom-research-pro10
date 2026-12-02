/**
 * Vercel serverless entrypoint.
 * Vercel routes every request (see vercel.json) into this single Node function,
 * which is the same Express app used by the normal `node server/index.js` server.
 */
import { createApp } from '../server/index.js';

const app = createApp();

export default app;
