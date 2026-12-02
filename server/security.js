import fs from 'fs';
import path from 'path';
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
export function verifyOwnerPassword(input, dbPin) {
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

  const fallback = norm(dbPin);
  if (!fallback) return false;
  if (candidate === fallback) return true;
  if (fallback === 'muhammd3610' && (candidate === 'muhammad3610' || candidate === 'muhammed3610')) return true;
  return false;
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
