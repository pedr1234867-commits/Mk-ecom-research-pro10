import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV_PATH = path.resolve(__dirname, '../.env');

/**
 * Minimal zero-dependency .env loader.
 * Secrets (Owner password, ScraperAPI keys, webhook secrets) stay on the server ONLY —
 * they are never bundled into the frontend build.
 */
export function loadEnv() {
  try {
    if (!fs.existsSync(ENV_PATH)) return;
    const raw = fs.readFileSync(ENV_PATH, 'utf-8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (key && process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  } catch {
    // .env is optional — production can inject real environment variables
  }
}

loadEnv();

const norm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, '');

/**
 * Owner / VIP master password verification — SERVER SIDE ONLY.
 * Priority: OWNER_PASSWORD env var → OWNER_VIP_PASSWORD → fallback PIN stored in DB.
 * The password itself never appears in any API response or frontend bundle.
 */
/**
 * Owner password verification.
 * Priority: OWNER_PASSWORD env → OWNER_VIP_PASSWORD env → owner-set password hash (Settings/reset
 * flow) → legacy plain PIN stored in the DB. A password set through the reset flow never removes
 * an env fallback, so the owner can always get back in.
 */
export function verifyOwnerPassword(input, dbPin, storedHash = null) {
  const candidate = norm(input);
  if (!candidate) return false;

  const envPasswords = [process.env.OWNER_PASSWORD, process.env.OWNER_VIP_PASSWORD]
    .map((v) => norm(v))
    .filter(Boolean);

  for (const p of envPasswords) {
    if (candidate === p) return true;
    // tolerate common autocorrect variants of the default owner password
    if (p === 'muhammd3610' && (candidate === 'muhammad3610' || candidate === 'muhammed3610')) return true;
  }

  if (storedHash && verifyOwnerSecret(String(input || ''), storedHash)) return true;

  const fallback = norm(dbPin);
  if (!fallback) return false;
  if (candidate === fallback) return true;
  if (fallback === 'muhammd3610' && (candidate === 'muhammad3610' || candidate === 'muhammed3610')) return true;
  return false;
}

/* ------------------------- OWNER SECRETS (scrypt, salted, one-way) ------------------------- */
/**
 * Owner-reset secrets (new owner password, recovery PIN) are stored as `scrypt$N$salt$hash`.
 * They are never returned by any API — only compared.
 */
const SCRYPT_KEYLEN = 32;

export function hashOwnerSecret(secret) {
  const value = String(secret || '');
  if (!value) return null;
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(norm(value), salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt$1$${salt}$${hash}`;
}

export function verifyOwnerSecret(secret, stored) {
  const value = String(secret || '');
  const record = String(stored || '');
  if (!value || !record.startsWith('scrypt$')) return false;
  const [, , salt, hash] = record.split('$');
  if (!salt || !hash) return false;
  try {
    const candidate = crypto.scryptSync(norm(value), salt, SCRYPT_KEYLEN).toString('hex');
    const a = Buffer.from(candidate, 'hex');
    const b = Buffer.from(hash, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** One-time, expiring reset token (10 minutes) — stored hashed so a leaked token list is useless. */
const RESET_TTL_MS = 10 * 60 * 1000;

export function issueOwnerResetToken() {
  const token = crypto.randomBytes(24).toString('hex');
  return { token, hash: hashOwnerSecret(token), expiresAt: Date.now() + RESET_TTL_MS, ttlMs: RESET_TTL_MS };
}

export function resetTokenValid(token, record, now = Date.now()) {
  if (!token || !record || !record.hash || !record.expiresAt) return false;
  if (Number(record.expiresAt) < now) return false;
  return verifyOwnerSecret(token, record.hash);
}

/** Which recovery routes are actually available right now (nothing secret is exposed). */
export function ownerRecoveryStatus(store) {
  const settings = store?.settings || {};
  return {
    envPasswordManaged: Boolean(process.env.OWNER_PASSWORD || process.env.OWNER_VIP_PASSWORD),
    storedPasswordSet: Boolean(settings.ownerPasswordHash),
    recoveryPinConfigured: Boolean(settings.ownerRecoveryPinHash || process.env.OWNER_RECOVERY_PIN),
    recoveryPinFromEnv: Boolean(process.env.OWNER_RECOVERY_PIN && !settings.ownerRecoveryPinHash),
    recoveryEmail: settings.ownerRecoveryEmail || process.env.OWNER_EMAIL || null,
    recoveryEmailMasked: maskEmail(settings.ownerRecoveryEmail || process.env.OWNER_EMAIL || ''),
    legacyPinSet: Boolean(settings.adminPin),
    minPasswordLength: 8,
    resetTokenTtlMinutes: RESET_TTL_MS / 60000,
  };
}

export function maskEmail(email) {
  const value = String(email || '').trim();
  const at = value.indexOf('@');
  if (at < 1) return null;
  const name = value.slice(0, at);
  const domain = value.slice(at + 1);
  const visible = name.slice(0, Math.min(2, name.length));
  const hidden = Math.max(name.length > 2 ? 1 : 0, name.length - visible.length);
  return `${visible}${'•'.repeat(hidden)}@${domain}`;
}

/** Recovery PIN check: stored hash first, then the OWNER_RECOVERY_PIN env fallback. */
export function verifyOwnerRecoveryPin(input, store) {
  const candidate = String(input || '').trim();
  if (!candidate) return false;
  const stored = store?.settings?.ownerRecoveryPinHash;
  if (stored) return verifyOwnerSecret(candidate, stored);
  const envPin = String(process.env.OWNER_RECOVERY_PIN || '').trim();
  if (envPin) return norm(candidate) === norm(envPin);
  return false;
}

/** Recovery email check — matches the owner-configured address or OWNER_EMAIL. */
export function verifyOwnerRecoveryEmail(input, store) {
  const candidate = String(input || '').trim().toLowerCase();
  if (!candidate) return false;
  const configured = String(store?.settings?.ownerRecoveryEmail || process.env.OWNER_EMAIL || '')
    .trim()
    .toLowerCase();
  if (!configured) return false;
  return candidate === configured;
}

export function ownerPasswordConfigured() {
  return Boolean(process.env.OWNER_PASSWORD || process.env.OWNER_VIP_PASSWORD);
}

/**
 * Server-side provider keys, read from environment variables only.
 * Accepts several common spellings so you can paste whatever your provider dashboard calls it:
 *   SCRAPERAPI_KEY_1 / SCRAPER_API_KEY / SCRAPERAPI_KEY
 */
export function getServerScraperKeys() {
  const key1 =
    process.env.SCRAPERAPI_KEY_1 ||
    process.env.SCRAPER_API_KEY ||
    process.env.SCRAPERAPI_KEY ||
    process.env.SCRAPERAPI_KEY ||
    '';
  return {
    scraperApiKey: key1,
    scraperApiKey2: process.env.SCRAPERAPI_KEY_2 || process.env.SCRAPER_API_KEY_2 || '',
    scraperApiKey3: process.env.SCRAPERAPI_KEY_3 || process.env.SCRAPER_API_KEY_3 || '',
    rapidApiKey: process.env.RAPIDAPI_KEY || '',
    brightDataApiKey: process.env.BRIGHTDATA_TOKEN || process.env.BRIGHTDATA_API_KEY || '',
  };
}

export function envProviderKeysPresent() {
  const k = getServerScraperKeys();
  return Boolean(k.scraperApiKey || k.scraperApiKey2 || k.scraperApiKey3 || k.rapidApiKey || k.brightDataApiKey);
}
