/**
 * DEVICE-LEVEL CACHE OF REAL /dp DATA.
 *
 * When a user fetches a real Amazon product page we always show the verified numbers
 * immediately. If the server-side database is unavailable (e.g. a misconfigured
 * SUPABASE_URL), the user's own browser still keeps what Amazon actually returned, so the
 * card keeps showing real BSR / sales after a reload instead of silently reverting.
 * Nothing is estimated here — only values parsed from the real product page are stored.
 */
const KEY = 'ecomresearch_real_asin_data_v1';

export interface LocalRealData {
  asin: string;
  bsr: number | null;
  bsrCategory?: string | null;
  monthlyUnits: number | null;
  seller?: string | null;
  rating?: number | null;
  ratingsTotal?: number | null;
  price?: number | null;
  source: string;
  /** ISO timestamp — filled automatically by saveLocalRealData. */
  at?: string;
}

function readAll(): Record<string, LocalRealData> {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Record<string, LocalRealData>) : {};
  } catch {
    return {};
  }
}

export function saveLocalRealData(entry: LocalRealData) {
  if (!entry?.asin) return;
  try {
    const all = readAll();
    all[entry.asin.toUpperCase()] = { ...entry, at: new Date().toISOString() };
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage full / private mode — the server copy is still authoritative */
  }
}

export function getLocalRealData(asin?: string | null): LocalRealData | null {
  if (!asin) return null;
  return readAll()[asin.toUpperCase()] || null;
}

/** Patch a catalog product with the device-cached REAL values (only fills what is missing). */
export function applyLocalRealData<T extends Record<string, any>>(product: T): T {
  const local = getLocalRealData(product?.asin);
  if (!local) return product;
  const hasRealBsr = product?.bsrDemand?.bsr?.value != null;
  const bsr = hasRealBsr ? product.bsrDemand.bsr.value : local.bsr;
  if (bsr == null) return product;
  const units = hasRealBsr ? product?.bsrDemand?.monthlyUnits?.value ?? null : local.monthlyUnits;
  const source = hasRealBsr
    ? product.bsrDemand.bsr.source
    : `Amazon /dp verified ${local.at ? new Date(local.at).toLocaleDateString() : 'today'} (saved on this device)`;
  return {
    ...product,
    bsr: bsr,
    bsrVerifiedFromDp: true,
    bsrDemand: {
      ...(product.bsrDemand || {}),
      bsr: { value: bsr, status: 'verified', source },
      monthlyUnits: {
        value: units,
        status: units != null ? 'estimated' : 'missing',
        source: units != null ? `Real BSR #${Number(bsr).toLocaleString()} → monthly units` : 'BSR available, sales pending',
      },
      dailyUnits: { value: units != null ? units / 30 : null, status: 'estimated', source: 'Derived from real BSR' },
      yearlyUnits: { value: units != null ? units * 12 : null, status: 'estimated', source: 'Derived from real BSR' },
      demandTier: product?.bsrDemand?.demandTier || 'REAL /dp VERIFIED',
    },
  } as T;
}
