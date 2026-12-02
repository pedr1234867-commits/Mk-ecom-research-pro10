// Safe storage utility with in-memory + window.name + localStorage/sessionStorage fallback.
// Works 100% reliably even inside strict cross-origin / sandboxed preview iframes!

const memoryStore = new Map<string, string>();
const WINDOW_NAME_PREFIX = '__ECOM_PRO_STORE__:';

function readWindowNameMap(): Record<string, string> {
  try {
    if (typeof window !== 'undefined' && typeof window.name === 'string' && window.name.startsWith(WINDOW_NAME_PREFIX)) {
      const parsed = JSON.parse(window.name.slice(WINDOW_NAME_PREFIX.length));
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore
  }
  return {};
}

function writeWindowNameMap(map: Record<string, string>): void {
  try {
    if (typeof window !== 'undefined') {
      window.name = WINDOW_NAME_PREFIX + JSON.stringify(map);
    }
  } catch {
    // ignore
  }
}

export function safeGet(key: string): string {
  const mem = memoryStore.get(key);
  if (mem !== undefined) return mem;

  const wn = readWindowNameMap()[key];
  if (wn) {
    memoryStore.set(key, wn);
    return wn;
  }

  try {
    const ls = window.localStorage.getItem(key);
    if (ls) {
      memoryStore.set(key, ls);
      return ls;
    }
  } catch {
    // blocked in sandboxed iframe
  }
  try {
    const ss = window.sessionStorage.getItem(key);
    if (ss) {
      memoryStore.set(key, ss);
      return ss;
    }
  } catch {
    // blocked in sandboxed iframe
  }
  return '';
}

export function safeSet(key: string, value: string): void {
  memoryStore.set(key, value);

  const wn = readWindowNameMap();
  wn[key] = value;
  writeWindowNameMap(wn);

  try {
    window.localStorage.setItem(key, value);
  } catch {
    // fallback already saved in memoryStore + window.name
  }
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // fallback already saved in memoryStore + window.name
  }
}

export function safeRemove(key: string): void {
  memoryStore.delete(key);

  const wn = readWindowNameMap();
  if (key in wn) {
    delete wn[key];
    writeWindowNameMap(wn);
  }

  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // ignore
  }
}

const OWNER_PIN_KEY = 'ecomresearch_owner_pin';
const LEGACY_PIN_KEY = 'ecomresearch_admin_pin';
const AUTH_TOKEN_KEY = 'ecomresearch_auth_token';
const BYOK_KEY = 'ecomresearch_byok_scraperapi_key';
const CLIENT_ID_KEY = 'ecomresearch_client_id';

export function getOwnerPin(): string {
  return safeGet(OWNER_PIN_KEY) || safeGet(LEGACY_PIN_KEY);
}

export function setOwnerPin(pin: string): void {
  safeSet(OWNER_PIN_KEY, pin);
  safeSet(LEGACY_PIN_KEY, pin);
}

export function clearOwnerPin(): void {
  safeRemove(OWNER_PIN_KEY);
  safeRemove(LEGACY_PIN_KEY);
}

export function getAuthToken(): string {
  return safeGet(AUTH_TOKEN_KEY);
}

export function setAuthToken(token: string): void {
  safeSet(AUTH_TOKEN_KEY, token);
}

export function clearAuthToken(): void {
  safeRemove(AUTH_TOKEN_KEY);
}

export function getByokKey(): string {
  return safeGet(BYOK_KEY);
}

export function setByokKey(key: string): void {
  safeSet(BYOK_KEY, key);
}

export function clearByokKey(): void {
  safeRemove(BYOK_KEY);
}

export function getOrCreateClientId(): string {
  const existing = safeGet(CLIENT_ID_KEY);
  if (existing) return existing;
  const fresh = `u-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
  safeSet(CLIENT_ID_KEY, fresh);
  return fresh;
}
