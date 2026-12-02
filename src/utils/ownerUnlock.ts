import { getAuthToken, getOrCreateClientId } from './storage';

export interface OwnerVerifyResult {
  ok: boolean;
  message: string;
  via: 'post' | 'get' | 'none';
  httpStatus?: number;
}

/**
 * Verifies the Owner PIN against the server with TWO transports:
 *  1) POST /api/admin/verify-pin  (JSON)
 *  2) GET  /api/admin/unlock?pin= (zero-preflight fallback for strict sandboxed iframes)
 * Never throws — always returns a readable result so the UI can show the real reason.
 */
export async function verifyOwnerPin(pin: string): Promise<OwnerVerifyResult> {
  const cleanPin = pin.trim();
  if (!cleanPin) return { ok: false, message: 'Please enter your Owner PIN.', via: 'none' };

  const clientId = getOrCreateClientId();
  const token = getAuthToken();

  // Transport 1 — JSON POST
  try {
    const res = await fetch('/api/admin/verify-pin', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'x-client-id': clientId,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ pin: cleanPin }),
    });
    const data = await res.json().catch(() => ({}) as any);
    if (res.ok && data.verified) {
      return { ok: true, message: 'Owner Mode activated — everything is FREE & UNLIMITED.', via: 'post', httpStatus: res.status };
    }
    if (res.status === 401) {
      return { ok: false, message: 'Incorrect Owner PIN. Please type it exactly.', via: 'post', httpStatus: 401 };
    }
  } catch {
    // fall through to GET transport
  }

  // Transport 2 — plain GET (no custom headers → no CORS preflight)
  try {
    const url = `/api/admin/unlock?pin=${encodeURIComponent(cleanPin)}&cid=${encodeURIComponent(clientId)}&t=${Date.now()}`;
    const res2 = await fetch(url, { method: 'GET', credentials: 'same-origin', cache: 'no-store' });
    const data2 = await res2.json().catch(() => ({}) as any);
    if (res2.ok && data2.verified) {
      return { ok: true, message: 'Owner Mode activated — everything is FREE & UNLIMITED.', via: 'get', httpStatus: res2.status };
    }
    return {
      ok: false,
      message:
        res2.status === 401
          ? 'Incorrect Owner PIN. Please type it exactly.'
          : `Server rejected the request (HTTP ${res2.status}). ${data2?.error || ''}`.trim(),
      via: 'get',
      httpStatus: res2.status,
    };
  } catch (err: any) {
    return {
      ok: false,
      message: `Could not reach the app server (${err?.message || 'network blocked'}). Please refresh and retry.`,
      via: 'none',
    };
  }
}

/**
 * Real browser-navigation unlock URL (no fetch, no CORS, no forms).
 * Visiting it makes the server register this device as Owner and redirect
 * back to the app with ?unlock=ok — this works inside strict sandboxed iframes.
 */
export function ownerUnlockUrl(pin: string): string {
  const clientId = getOrCreateClientId();
  return `/api/admin/unlock?pin=${encodeURIComponent(pin.trim())}&cid=${encodeURIComponent(clientId)}&redirect=1&t=${Date.now()}`;
}
