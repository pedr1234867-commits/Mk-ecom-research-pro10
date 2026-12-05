/**
 * Client-side registered-trademark guard.
 *
 * The server engine (`server/engines/authenticityEngine.js`) is the source scoring truth.
 * Catalogue rows analysed before that list was expanded still carry "LOW 5/100", so this
 * light guard re-checks the product text in the browser and upgrades the report instead of
 * showing a registered brand as low risk. `tests/opportunity.test.js` asserts this keyword
 * set stays a subset of the server list, so the two can never disagree.
 */

export const CLIENT_REGISTERED_BRANDS = [
  { name: 'Apple', category: 'Consumer Tech', keywords: ['apple', 'airpods', 'airpod', 'iphone', 'ipad', 'macbook', 'magsafe', 'airtag', 'apple watch', 'apple pencil'] },
  { name: 'Samsung', category: 'Consumer Tech', keywords: ['samsung', 'galaxy buds', 'galaxy watch'] },
  { name: 'Anker', category: 'Consumer Tech', keywords: ['anker', 'soundcore', 'eufy', 'powercore'] },
  { name: 'Dyson', category: 'Home Appliance', keywords: ['dyson', 'airwrap', 'supersonic'] },
  { name: 'Nike', category: 'Apparel & Footwear', keywords: ['nike', 'air jordan', 'air force 1', 'air max', 'dunk low', 'swoosh'] },
  { name: 'Adidas', category: 'Apparel & Footwear', keywords: ['adidas', 'yeezy', 'ultraboost', 'samba', 'gazelle'] },
  { name: 'Stanley', category: 'Drinkware', keywords: ['stanley', 'stanley cup', 'stanley quencher', 'quencher h2'] },
  { name: 'YETI', category: 'Drinkware', keywords: ['yeti', 'yeti rambler'] },
  { name: 'Hydro Flask', category: 'Drinkware', keywords: ['hydro flask', 'hydroflask'] },
  { name: 'Owala', category: 'Drinkware', keywords: ['owala'] },
  { name: 'Ninja', category: 'Kitchen Appliance', keywords: ['ninja', 'ninja foodi', 'ninja creami', 'nutri ninja'] },
  { name: 'Lululemon', category: 'Apparel', keywords: ['lululemon'] },
  { name: 'CeraVe', category: 'Skincare', keywords: ['cerave'] },
  { name: 'Cetaphil', category: 'Skincare', keywords: ['cetaphil'] },
  { name: 'Olaplex', category: 'Haircare', keywords: ['olaplex'] },
  { name: 'The Ordinary', category: 'Skincare', keywords: ['the ordinary', 'deciem'] },
  { name: 'medicube', category: 'K-Beauty', keywords: ['medicube'] },
  { name: 'COSRX', category: 'K-Beauty', keywords: ['cosrx', 'snail mucin'] },
  { name: 'Laneige', category: 'K-Beauty', keywords: ['laneige'] },
  { name: 'Anua', category: 'K-Beauty', keywords: ['anua', 'heartleaf'] },
  { name: 'Beauty of Joseon', category: 'K-Beauty', keywords: ['beauty of joseon', 'joseon'] },
  { name: 'SKIN1004', category: 'K-Beauty', keywords: ['skin1004'] },
  { name: 'Round Lab', category: 'K-Beauty', keywords: ['round lab', 'roundlab'] },
  { name: 'Torriden', category: 'K-Beauty', keywords: ['torriden'] },
  { name: 'Dr. Jart+', category: 'K-Beauty', keywords: ['dr. jart', 'dr jart'] },
  { name: 'Innisfree', category: 'K-Beauty', keywords: ['innisfree'] },
  { name: 'Sulwhasoo', category: 'K-Beauty', keywords: ['sulwhasoo'] },
  { name: 'Glow Recipe', category: 'Skincare', keywords: ['glow recipe'] },
  { name: "Paula's Choice", category: 'Skincare', keywords: ["paula's choice", 'paulas choice'] },
  { name: 'La Roche-Posay', category: 'Skincare', keywords: ['la roche-posay', 'la roche posay'] },
];

const escapeRe = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const COMPATIBLE_SAFE_PATTERN =
  /\b(compatible\s+with|magsafe[-\s]?compatible|for\s+apple|for\s+iphone|for\s+airpods|fits\s+stanley|replacement\s+band\s+for|case\s+for)\b/i;

/** Finds the first registered trademark mentioned in the product's identity text. */
export function detectRegisteredBrand(input) {
  const identity = `${(input && input.title) || ''} ${(input && input.brand) || ''}`.trim();
  const full = `${identity} ${(input && input.description) || ''}`.trim();

  for (const pass of [identity, full]) {
    if (!pass) continue;
    for (const entry of CLIENT_REGISTERED_BRANDS) {
      for (const keyword of entry.keywords) {
        if (new RegExp(`\\b${escapeRe(keyword)}\\b`, 'i').test(pass)) {
          return { name: entry.name, category: entry.category, matchedKeyword: keyword };
        }
      }
    }
  }
  return null;
}

const FALLBACK_REPORT = {
  riskScore: 5,
  level: 'LOW',
  isCounterfeitLikely: false,
  isCompatibleAccessory: false,
  matchedBrands: [],
  signals: [],
  amazonGatingStatus: 'LIKELY UNGATED (VERIFY IN SELLER CENTRAL)',
  shopifyPolicyStatus: 'SAFE FOR PRIVATE LABEL / DTC',
  checklist: [],
};

/**
 * Returns an authenticity report that can never show a known registered brand as low risk.
 * Returns the input object untouched when the server already flagged it, or nothing matched.
 */
export function applyBrandGuard(authenticity, product) {
  const base = authenticity || FALLBACK_REPORT;
  if (base.registeredBrand && base.registeredBrand.detected) return base;

  const hit = detectRegisteredBrand(product);
  if (!hit) return base;

  const isCompatible =
    Boolean(base.isCompatibleAccessory) ||
    (COMPATIBLE_SAFE_PATTERN.test(`${(product && product.title) || ''} ${(product && product.description) || ''}`) &&
      !new RegExp(`\\b${escapeRe(hit.name)}\\b`, 'i').test((product && product.brand) || ''));

  if (isCompatible) {
    return {
      ...base,
      riskScore: Math.max(base.riskScore || 0, 25),
      level: base.level === 'LOW' ? 'MODERATE' : base.level,
      isCompatibleAccessory: true,
      registeredBrand: {
        detected: true,
        name: hit.name,
        category: hit.category,
        matchedKeyword: hit.matchedKeyword,
        ipProtected: false,
      },
    };
  }

  const riskScore = Math.max(base.riskScore || 0, 60);
  const already = (base.signals || []).some((s) => s.code === 'REGISTERED_BRAND_IP_PROTECTED');

  return {
    ...base,
    riskScore,
    level: riskScore >= 75 ? 'CRITICAL' : 'HIGH',
    registeredBrand: {
      detected: true,
      name: hit.name,
      category: hit.category,
      matchedKeyword: hit.matchedKeyword,
      ipProtected: true,
    },
    amazonGatingStatus: 'LIKELY GATED / IP RESTRICTED',
    shopifyPolicyStatus: 'MODERATE-HIGH IP TAKEDOWN RISK',
    signals: already
      ? base.signals
      : [
          {
            severity: 'HIGH',
            code: 'REGISTERED_BRAND_IP_PROTECTED',
            message: `Registered trademark detected: ${hit.name}. Reselling this exact branded product needs authorised wholesale plus a Letter of Authorization — Source Generic / Private Label OEM instead.`,
          },
          ...(base.signals || []),
        ],
  };
}
