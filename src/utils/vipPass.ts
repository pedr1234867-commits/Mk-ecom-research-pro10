/**
 * VIP invite pass — stored in localStorage so the UI can unlock instantly.
 * The SERVER is the source of truth: /api/catalog + /api/vip/pass only unlock when a
 * non-revoked, non-expired pass exists for this device's client id.
 */
export interface VipPass {
  code: string;
  label?: string;
  plan?: string;
  expiresAt: number | null;
}

const KEY = 'ecom_vip_pass_v1';

export function getVipPass(): VipPass | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as VipPass;
    if (!parsed?.code) return null;
    if (parsed.expiresAt && Number(parsed.expiresAt) < Date.now()) {
      localStorage.removeItem(KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function setVipPass(pass: VipPass): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(pass));
  } catch {
    /* storage may be blocked in private mode — ignore */
  }
}

export function clearVipPass(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export function isVipPassActive(): boolean {
  return Boolean(getVipPass());
}
