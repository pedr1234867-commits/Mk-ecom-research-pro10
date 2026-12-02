/**
 * Zero-dependency in-memory rate limiter (sliding window per IP + bucket).
 * Protects the server (and your ScraperAPI credits) from bots, scrapers and brute force.
 */

const buckets = new Map();

function now() {
  return Date.now();
}

function clientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return (fwd || req.ip || 'unknown').replace(/^::ffff:/, '');
}

export function createRateLimiter({ windowMs = 60_000, max = 60, name = 'api', skip = () => false, onLimited = null } = {}) {
  return function rateLimiter(req, res, next) {
    if (skip(req)) return next();

    const key = `${name}:${clientIp(req)}`;
    const t = now();
    const hits = (buckets.get(key) || []).filter((ts) => t - ts < windowMs);

    if (hits.length >= max) {
      const retryAfter = Math.ceil((windowMs - (t - hits[0])) / 1000);
      if (typeof onLimited === 'function') {
        res.setHeader('Retry-After', String(Math.max(1, retryAfter)));
        return onLimited(req, res, Math.max(1, retryAfter));
      }
      res.setHeader('Retry-After', String(Math.max(1, retryAfter)));
      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', '0');
      return res.status(429).json({
        error: `Too many requests. Please wait ${Math.max(1, retryAfter)} seconds and try again.`,
        rateLimited: true,
        retryAfter: Math.max(1, retryAfter),
      });
    }

    hits.push(t);
    buckets.set(key, hits);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - hits.length)));
    next();
  };
}

/** Periodically drop stale buckets so memory stays flat. */
export function startRateLimitJanitor(intervalMs = 5 * 60_000) {
  const timer = setInterval(() => {
    const t = now();
    for (const [key, hits] of buckets.entries()) {
      const alive = hits.filter((ts) => t - ts < 10 * 60_000);
      if (alive.length === 0) buckets.delete(key);
      else buckets.set(key, alive);
    }
  }, intervalMs);
  if (timer.unref) timer.unref();
  return timer;
}

export function getRateLimitBuckets() {
  return buckets;
}
