import crypto from 'crypto';

const TOKEN_SECRET =
  process.env.AUTH_TOKEN_SECRET || 'ecomresearch-pro-saas-hmac-secret-v1-change-in-prod';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, key] = storedHash.split(':');
  const derived = crypto.scryptSync(String(password), salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

/**
 * @param {object} user  the account (or the synthetic site-owner)
 * @param {object} extra optional extra claims — e.g. `{ sid }` binds an owner cookie to one
 *                       revocable device session without changing the token format.
 */
export function signAuthToken(user, extra = {}) {
  const payload = {
    sub: user.id,
    email: user.email,
    ...(extra && typeof extra === 'object' ? extra : {}),
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60, // 30 days
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyAuthToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8'));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name || user.email.split('@')[0],
    provider: user.provider || 'email',
    // Paid tiers (pro / pro_plus / elite / friend) survive — never silently downgraded to 'free'.
    plan: ['free', 'pro', 'pro_plus', 'elite', 'friend'].includes(user.plan) ? user.plan : 'free',
    createdAt: user.createdAt,
    upgradedAt: user.upgradedAt || null,
  };
}

export function verifyLemonSqueezySignature(rawBody, signatureHeader, webhookSecret) {
  if (!webhookSecret || !signatureHeader) return false;
  const hmac = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  const sigBuf = Buffer.from(String(signatureHeader).trim());
  const hmacBuf = Buffer.from(hmac);
  if (sigBuf.length !== hmacBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, hmacBuf);
}
