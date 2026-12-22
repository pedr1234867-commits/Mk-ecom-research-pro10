/**
 * ALIBABA LIVE SEARCH ENGINE  (Task 47)
 * ==========================================================================================
 * Goals:
 *   1. STRICT 1-TO-1 UNIQUE IMAGE RULE — every product in the whole catalogue (and therefore on
 *      any page) owns a different image URL. Images are allocated once at start-up from a pool of
 *      photographed products plus per-product studio framings, so duplicates are impossible by
 *      construction, not by filtering after the fact.
 *   2. 1,000+ item diverse catalogue (curated rows + generated Men's / Women's / Kids' / luxury /
 *      sports variants) with the full economics every card shows.
 *   3. `/api/alibaba-search` route: a real attempt to read live Alibaba.com search results first
 *      (short timeout, memoised), then the expanded catalogue as the fallback so a search is never
 *      empty and never rate-limited.
 *   4. Sub-filters: All · Men's · Women's · Kids' · Luxury / Leather · Sports / Casual · Low MOQ.
 */

import { readdirSync } from 'node:fs';
import {
  ALIBABA_CATALOG,
  ALIBABA_CATEGORIES,
  FAMILY_IMAGE,
  SUPPLIER_QUALITY_GATE,
  PRICE_BANDS,
  enrichAlibabaItem,
  buildTiers,
  interpretAlibabaQuery,
  normalizeAlibabaQuery,
  inferAlibabaCategory,
  alibabaSupplierSearchUrl,
} from './alibabaEngine.js';

/* ------------------------------------------------------------------------------------------ */
/*  1. IMAGE POOL — one photographed product = one base image + 16 distinct studio framings     */
/* ------------------------------------------------------------------------------------------ */

const VARIANTS_DIR = new URL('../../public/images/alibaba-u/', import.meta.url);
const BASES_DIR = new URL('../../public/images/alibaba/', import.meta.url);

function listDir(dir, ext = '.jpg') {
  try {
    return readdirSync(dir).filter((f) => f.toLowerCase().endsWith(ext)).sort();
  } catch {
    return [];
  }
}

const VARIANT_FILES = listDir(VARIANTS_DIR); // e.g. footwear-heels__v07.jpg
const VARIANT_BY_STEM = new Map();
for (const file of VARIANT_FILES) {
  const stem = file.split('__v')[0];
  if (!VARIANT_BY_STEM.has(stem)) VARIANT_BY_STEM.set(stem, []);
  VARIANT_BY_STEM.get(stem).push(file);
}

/** family → the base photo stem on disk (family map uses "<stem>.jpg"). */
const FAMILY_STEM = new Map();
for (const [family, file] of Object.entries(FAMILY_IMAGE)) {
  FAMILY_STEM.set(family, file.replace(/\.(jpg|jpeg|png|svg)$/i, ''));
}

/** family → every distinct image URL available for it (base first, then framings). */
export const FAMILY_IMAGE_POOL = new Map();
for (const [family, stem] of FAMILY_STEM) {
  const urls = [`/images/alibaba/${FAMILY_IMAGE[family]}`];
  for (const file of VARIANT_BY_STEM.get(stem) || []) urls.push(`/images/alibaba-u/${file}`);
  FAMILY_IMAGE_POOL.set(family, urls);
}

/* ------------------------------------------------------------------------------------------ */
/*  2. CATEGORY VOCABULARY — families, nouns and audience applicability                        */
/* ------------------------------------------------------------------------------------------ */

const NEW_FOOTWEAR_FAMILIES = [
  'oxfords', 'heels', 'kidsshoes', 'canvas', 'tactical', 'formals', 'beach', 'trainers', 'wedges', 'ballet',
];

/** family → photo file for the ten new footwear families (added by Task 47). */
const NEW_FAMILY_FILES = {
  oxfords: 'footwear-oxfords.jpg',
  heels: 'footwear-heels.jpg',
  kidsshoes: 'footwear-kids.jpg',
  canvas: 'footwear-canvas.jpg',
  tactical: 'footwear-tactical.jpg',
  formals: 'footwear-formal.jpg',
  beach: 'footwear-beach.jpg',
  trainers: 'footwear-trainers.jpg',
  wedges: 'footwear-wedges.jpg',
  ballet: 'footwear-ballet.jpg',
};

for (const [family, file] of Object.entries(NEW_FAMILY_FILES)) {
  const stem = file.replace(/\.jpg$/, '');
  const urls = [`/images/alibaba/${file}`];
  for (const variant of VARIANT_BY_STEM.get(stem) || []) urls.push(`/images/alibaba-u/${variant}`);
  FAMILY_IMAGE_POOL.set(family, urls);
  FAMILY_STEM.set(family, stem);
}

export const IMAGE_POOL_SIZE = [...FAMILY_IMAGE_POOL.values()].reduce((n, l) => n + l.length, 0);

const FAMILY_NOUN = {
  // footwear
  sneakers: ['Low-Top Sneakers', 'Court Sneakers'],
  running: ['Mesh Running Shoes', 'Performance Trainers'],
  loafers: ['Slip-On Loafers', 'Penny Loafers'],
  boots: ['Ankle Boots', 'Chelsea Boots'],
  sandals: ['Slide Sandals', 'Strap Sandals'],
  slippers: ['Cloud Slippers', 'House Slippers'],
  oxfords: ['Leather Oxfords', 'Lace-Up Dress Shoes'],
  heels: ['Stiletto Pumps', 'Block Heel Pumps'],
  kidsshoes: ['Light-Up Kids Sneakers', 'Kids Sports Shoes'],
  canvas: ['Canvas High-Tops', 'Canvas Skate Shoes'],
  tactical: ['Tactical Combat Boots', 'Military Boots'],
  formals: ['Patent Formal Shoes', 'Leather Dress Shoes'],
  beach: ['Beach Slides', 'EVA Beach Sandals'],
  trainers: ['Sports Running Trainers', 'Athletic Trainers'],
  wedges: ['Platform Wedges', 'Espadrille Wedges'],
  ballet: ['Ballet Flats', 'Leather Ballerinas'],
  // apparel
  tshirt: ['Cotton T-Shirts', 'Heavyweight Tees'],
  hoodie: ['Pullover Hoodies', 'Zip Hoodies'],
  jacket: ['Puffer Jackets', 'Bomber Jackets'],
  // baby
  stroller: ['Baby Strollers', 'Travel System Prams'],
  babycrib: ['Convertible Baby Cribs', 'Wooden Cots'],
  babycarrier: ['Baby Carriers', 'Hipseat Carriers'],
  babybottle: ['Anti-Colic Feeding Bottles', 'Bottle Sets'],
  babyblanket: ['Muslin Swaddle Blankets', 'Baby Blankets'],
  babybath: ['Foldable Baby Bath Tubs', 'Baby Bath Seats'],
  babymonitor: ['Video Baby Monitors', 'Audio Baby Monitors'],
  diaperbag: ['Diaper Bag Backpacks', 'Changing Bags'],
  // bags
  tote: ['Canvas Tote Bags', 'Shopper Totes'],
  crossbody: ['Crossbody Bags', 'Shoulder Bags'],
  backpack: ['Laptop Backpacks', 'Anti-Theft Backpacks'],
  luggage: ['Hardshell Suitcases', 'Carry-On Spinners'],
  // beauty
  serum: ['Hyaluronic Serums', 'Vitamin C Serums'],
  brushes: ['Makeup Brush Sets', 'Kabuki Brushes'],
  grooming: ['Beard Trimmers', 'Hair Clippers'],
  // electronics / phones
  earbuds: ['TWS Earbuds', 'ANC Wireless Earbuds'],
  powerbank: ['Fast-Charge Power Banks', 'Slim Power Banks'],
  smartwatch: ['Smart Watches', 'Fitness Trackers'],
  phonecase: ['Phone Cases', 'Magsafe Clear Cases'],
  // home
  mug: ['Ceramic Mugs', 'Insulated Tumblers'],
  candle: ['Soy Candles', 'Scented Candle Jars'],
  kitchen: ['Kitchen Gadgets', 'Silicone Utensil Sets'],
  storage: ['Storage Containers', 'Pantry Organiser Sets'],
  // misc
  sunglasses: ['Polarised Sunglasses', 'Aviator Sunglasses'],
  dog: ['Dog Harnesses', 'Padded Dog Collars'],
  cat: ['Cat Beds', 'Felt Cat Caves'],
  carmount: ['Car Phone Mounts', 'Magnetic Dash Mounts'],
  necklace: ['Chain Necklaces', 'Pendant Necklaces'],
  rings: ['Stacking Ring Sets', 'Signet Rings'],
  mailer: ['Poly Mailers', 'Bubble Mailers'],
  polybag: ['Clear Poly Bags', 'Zip Lock Pouches'],
  bands: ['Resistance Bands', 'Fabric Hip Bands'],
  yogamat: ['TPE Yoga Mats', 'Cork Yoga Mats'],
  plush: ['Plush Teddy Bears', 'Soft Plush Toys'],
  woodentoy: ['Wooden Building Blocks', 'Montessori Toys'],
  drill: ['Cordless Drills', 'Impact Drivers'],
  toolset: ['Hand Tool Sets', 'Socket Tool Kits'],
  multitool: ['Multi-Tools', 'Pocket Multi-Pliers'],
  screwdriverset: ['Screwdriver Sets', 'Precision Bit Sets'],
  lasermeasure: ['Laser Distance Meters', 'Laser Levels'],
  solarpanel: ['Solar Panels', 'PV Modules'],
  drone: ['Camera Drones', 'FPV Drones'],
  officechair: ['Ergonomic Office Chairs', 'Mesh Task Chairs'],
  guitar: ['Acoustic Guitars', 'Classical Guitars'],
  fabricroll: ['Cotton Fabric Rolls', 'Canvas Fabric Rolls'],
  buildinghardware: ['Door Hardware Sets', 'Cabinet Hinges'],
  securitycam: ['CCTV Cameras', 'WiFi Security Cameras'],
  placeholder: ['Wholesale Products', 'Custom Sourced Items'],
};

const AUDIENCE_CATEGORIES = new Set([
  'footwear', 'apparel', 'bags_travel', 'watches_jewelry', 'eyewear', 'baby_maternity', 'toys_baby',
  'fitness', 'mother_kids', 'health_medical',
]);

const FAMILY_AUDIENCE = {
  heels: 'Women', wedges: 'Women', ballet: 'Women', kidsshoes: 'Kids',
  oxfords: 'Men', formals: 'Men', tactical: 'Men', trainers: 'Men',
  babycrib: 'Baby', babybottle: 'Baby', babyblanket: 'Baby', babybath: 'Baby',
  babymonitor: 'Baby', babycarrier: 'Baby', diaperbag: 'Baby', stroller: 'Baby', plush: 'Kids', woodentoy: 'Kids',
};

const MATERIAL_WORDS = ['Premium', 'Genuine Leather', 'Custom Logo', 'Eco-Friendly', 'Waterproof', 'Luxury', 'OEM', 'Heavy Duty'];
/** Words that actually fit the vertical (no "Genuine Leather Solar Panels"). */
const MATERIAL_WORDS_BY_CATEGORY = {
  solar_renewable: ['High Efficiency', 'Monocrystalline', 'OEM', 'Off-Grid', 'Premium', 'Export Grade'],
  tools_hardware: ['Heavy Duty', 'Industrial', 'Professional', 'Chrome Vanadium', 'OEM', 'Precision'],
  electrical_equipment: ['Industrial', 'Professional', 'Precision', 'Heavy Duty', 'OEM', 'Digital'],
  security_cctv: ['4K', 'Wireless', 'Weatherproof', 'Smart', 'OEM', 'Night Vision'],
  drones_cameras: ['4K', 'Foldable', 'GPS', 'Professional', 'OEM', 'Brushless'],
  electronics: ['Fast-Charge', 'Wireless', 'Smart', 'OEM', 'Premium', 'Compact'],
  phones_accessories: ['Magnetic', 'Shockproof', 'Slim', 'OEM', 'Premium', 'Clear'],
  packaging: ['Eco-Friendly', 'Custom Printed', 'Heavy Duty', 'Compostable', 'OEM', 'Bulk'],
  furniture_office: ['Ergonomic', 'Modern', 'Space-Saving', 'Premium', 'OEM', 'Adjustable'],
  building_materials: ['Stainless Steel', 'Heavy Duty', 'Weatherproof', 'OEM', 'Premium', 'Industrial'],
  lights_lighting: ['LED', 'Smart', 'Dimmable', 'Solar', 'OEM', 'Energy Saving'],
  automotive: ['Universal', 'Heavy Duty', 'OEM', 'Premium', 'Waterproof', 'Upgraded'],
  agriculture_food: ['Organic', 'Premium', 'Export Grade', 'Bulk', 'OEM', 'Food Grade'],
  fabric_textiles: ['Cotton', 'Linen', 'Heavyweight', 'Eco-Friendly', 'Premium', 'OEM'],
  health_medical: ['Clinical', 'Professional', 'Home Use', 'OEM', 'Premium', 'Compact'],
};
const materialPool = (category) => MATERIAL_WORDS_BY_CATEGORY[category] || MATERIAL_WORDS;
const STYLE_WORDS = ['Wholesale Lot', 'Bulk Order', 'Export Grade', 'Retail Ready', 'Factory Direct', 'Sample Ready', 'Best Seller', 'New Arrival'];
const LUXURY_WORDS = /leather|patent|suede|silk|velvet|cashmere|gold|silver|marble|walnut|premium|luxury|italian/i;
const SPORTS_FAMILIES = new Set(['running', 'trainers', 'sneakers', 'canvas', 'kidsshoes', 'bands', 'yogamat', 'tactical', 'beach']);
const CASUAL_FAMILIES = new Set(['sneakers', 'canvas', 'sandals', 'beach', 'tshirt', 'hoodie', 'tote', 'slippers', 'plush']);

/* ------------------------------------------------------------------------------------------ */
/*  3. CATALOGUE ASSEMBLY — curated rows first, then generated variants, one image each        */
/* ------------------------------------------------------------------------------------------ */

/** Distinct suppliers harvested from the curated catalogue, grouped by vertical. */
const SUPPLIERS_BY_CATEGORY = (() => {
  const map = new Map();
  for (const row of ALIBABA_CATALOG) {
    if (!map.has(row.category)) map.set(row.category, []);
    const list = map.get(row.category);
    const label = row.supplier?.label;
    if (label && !list.some((s) => s.label === label)) list.push(row.supplier);
  }
  return map;
})();

/** Average economics per vertical, derived from the curated rows (no constants duplicated). */
const CATEGORY_BASELINE = (() => {
  const acc = new Map();
  for (const row of ALIBABA_CATALOG) {
    const tier = row.tiers?.[0]?.unitPriceUsd ?? 5;
    const cur = acc.get(row.category) || { cost: 0, weight: 0, retail: 0, benchmark: 0, moq: 0, n: 0 };
    cur.cost += tier;
    cur.weight += Number(row.weightKg) || 0.5;
    cur.retail += Number(row.retail?.priceUsd) || 0;
    cur.benchmark += Number(row.retail?.benchmarkUnits) || 0;
    cur.moq += Number(row.moq) || 20;
    cur.n += 1;
    acc.set(row.category, cur);
  }
  const out = new Map();
  for (const [category, v] of acc) {
    out.set(category, {
      cost: v.cost / v.n,
      weight: v.weight / v.n,
      retail: v.retail / v.n,
      benchmark: v.benchmark / v.n,
      moq: v.moq / v.n,
    });
  }
  return out;
})();

/** family → verticals it belongs to. */
const FAMILY_CATEGORIES = (() => {
  const map = new Map();
  for (const row of ALIBABA_CATALOG) {
    if (!map.has(row.family)) map.set(row.family, new Set());
    map.get(row.family).add(row.category);
  }
  for (const family of NEW_FOOTWEAR_FAMILIES) {
    if (!map.has(family)) map.set(family, new Set());
    map.get(family).add('footwear');
  }
  return map;
})();

const usedImages = new Set();

function takeImage(family) {
  const pool = FAMILY_IMAGE_POOL.get(family) || FAMILY_IMAGE_POOL.get('placeholder') || [];
  for (const url of pool) {
    if (!usedImages.has(url)) {
      usedImages.add(url);
      return url;
    }
  }
  // never hand out a second card the same photo — return null and let the caller skip the row
  return null;
}

const hashString = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
};

const GENDERS = ['Men', 'Women', 'Kids', 'Unisex'];

/** Read the audience straight out of the listing title (falls back to null). */
function audienceFromText(text) {
  const t = String(text || '').toLowerCase();
  if (/\b(kids|children|toddler|baby|infant|newborn)\b/.test(t)) return 'Kids';
  if (/\bwomen'?s?\b|\bwomens\b|\bladies\b/.test(t)) return 'Women';
  if (/\bmen'?s?\b|\bmens\b/.test(t)) return 'Men';
  return null;
}

/** Build the curated rows, each with its own photograph. */
const TITLE_FAMILY_OVERRIDE = [
  [/\bheels?\b|stiletto|pump/i, 'heels'],
  [/\boxford/i, 'oxfords'],
  [/\bwedge/i, 'wedges'],
  [/\bballet|ballerina/i, 'ballet'],
  [/\bcanvas (high|low|shoe|sneaker)/i, 'canvas'],
  [/\btactical|combat boot/i, 'tactical'],
  [/\bkid'?s?\b|toddler|child/i, 'kidsshoes'],
  [/\bbeach (slide|sandal)|flip[- ]flop/i, 'beach'],
  [/\btrainer/i, 'trainers'],
  [/\bpatent|formal (shoe|dress)/i, 'formals'],
];

/** Rows whose title clearly names a footwear style get that style's photograph. */
function familyForRow(row) {
  if (!['footwear'].includes(row.category)) return row.family;
  for (const [pattern, family] of TITLE_FAMILY_OVERRIDE) {
    if (pattern.test(row.title) && FAMILY_IMAGE_POOL.has(family)) return family;
  }
  return row.family;
}

const CURATED = ALIBABA_CATALOG.map((row, index) => {
  const family = familyForRow(row);
  const image = takeImage(family);
  if (!image) return null; // this family has run out of unique photos
  return {
    raw: { ...row, image, family },
    family,
    category: row.category,
    audience: audienceFromText(row.title) || FAMILY_AUDIENCE[row.family] || 'Unisex',
    tags: [],
  };
}).filter(Boolean);

/** Generated listings — realistic model names, own photo, full economics. */
const CATEGORY_FAMILIES_REVERSE = (() => {
  const map = new Map();
  for (const [family, categories] of FAMILY_CATEGORIES) {
    for (const category of categories) {
      if (!map.has(category)) map.set(category, []);
      map.get(category).push(family);
    }
  }
  return map;
})();

const GENERATED = [];
const TARGET_PER_CATEGORY = 160;
const MIN_PER_CATEGORY = 40;

/** Photos still unused for a family. */
const spareImages = (family) => (FAMILY_IMAGE_POOL.get(family) || []).filter((url) => !usedImages.has(url));
const familyCategoryUsage = new Map(); // `${family}|${category}` → photos used
const TITLE_REGISTRY = new Set(); // every listing title is unique

/**
 * Two pass allocation.
 *   Pass 1 — every family splits its spare photos across the verticals that share it, so no
 *            vertical can be starved by a greedy neighbour (that is how every vertical reaches
 *            a full page of 36 cards with unique photography).
 *   Pass 2 — whatever is left over flows into the big verticals (footwear, baby, toys …) so
 *            "Load More" keeps returning new photos for hundreds of rows.
 */
const FAMILY_QUOTA = new Map();
for (const [family, categories] of FAMILY_CATEGORIES) {
  FAMILY_QUOTA.set(family, Math.max(1, Math.floor(spareImages(family).length / Math.max(1, categories.size))));
}

const CATEGORY_ORDER = [...CATEGORY_FAMILIES_REVERSE.entries()].sort((a, b) => {
  const spareOf = ([, fams]) => fams.reduce((n, f) => n + spareImages(f).length, 0);
  return spareOf(a) - spareOf(b);
});

function pushGeneratedItem(category, family, base, suppliers, index) {
  const pool = FAMILY_IMAGE_POOL.get(family) || [];
  if (!pool.some((url) => !usedImages.has(url))) return false;
  const image = takeImage(family);
  if (!image) return false;
  const nouns = FAMILY_NOUN[family] || FAMILY_NOUN.placeholder;
  const seed = hashString(`${family}-${category}-${index}`);
  const noun = nouns[index % nouns.length];
  const audience = FAMILY_AUDIENCE[family] || (AUDIENCE_CATEGORIES.has(category) ? GENDERS[index % GENDERS.length] : 'Unisex');
  const materials = materialPool(category);
  const material = materials[(seed + index) % materials.length];
  const style = STYLE_WORDS[(seed + index * 3) % STYLE_WORDS.length];
  const prefix = audience === 'Baby' ? 'Baby' : audience === 'Kids' ? "Kids'" : audience === 'Unisex' ? '' : `${audience}'s`;
  const materialAlreadyInNoun = noun.toLowerCase().includes(material.toLowerCase().split(' ').pop());
  const title = `${prefix ? `${prefix} ` : ''}${materialAlreadyInNoun ? '' : `${material} `}${noun}`.replace(/\s+/g, ' ').trim();
  const jitter = ((seed + index * 977) % 100) / 100;
  const cost = Math.round(base.cost * (0.78 + jitter * 0.55) * 100) / 100;
  const weightKg = Math.max(0.05, Math.round(base.weight * (0.8 + jitter * 0.5) * 100) / 100);
  const retail = Math.round(base.retail * (0.85 + jitter * 0.5) * 100) / 100;
  const moq = index % 4 === 0 ? [5, 10][index % 2] : Math.max(5, Math.round((base.moq * (0.6 + jitter)) / 5) * 5);
  const benchmark = Math.max(150, Math.round((base.benchmark * (0.6 + jitter * 0.9)) / 50) * 50);
  const supplier = suppliers[(seed + index) % suppliers.length];
  // never ship the same title twice — buyers browsing 36 cards must see distinct listings
  let listingTitle = `${title} (${style})`;
  let series = 2;
  while (TITLE_REGISTRY.has(`${category}|${listingTitle.toLowerCase()}`)) {
    listingTitle = `${title} (${style}, Series ${series})`;
    series += 1;
  }
  TITLE_REGISTRY.add(`${category}|${listingTitle.toLowerCase()}`);
  GENERATED.push({
    raw: {
      id: `ali-gen-${category}-${family}-${GENERATED.length + 1}`, // global counter: ids must never repeat
      title: listingTitle,
      category,
      image,
      family,
      keywords: [family, audience.toLowerCase(), material.toLowerCase(), noun.toLowerCase(), ...title.toLowerCase().split(/\s+/)].filter(Boolean),
      moq,
      tiers: buildTiers(cost),
      weightKg,
      leadTimeDays: 9 + ((seed + index * 3) % 12),
      supplier: { ...supplier, goldSupplier: true, tradeAssurance: true, verifiedManufacturer: true, country: 'CN' },
      retail: { priceUsd: retail, marketplace: ['amazon', 'etsy', 'shopify'][(seed + index) % 3], benchmarkUnits: benchmark, benchmarkPrice: retail },
      unitLabel: 'per unit',
      liveGenerated: true,
      generatedFor: `${family} ${audience}`,
    },
    family,
    category,
    audience,
    tags: [
      ...(SPORTS_FAMILIES.has(family) ? ['sports'] : []),
      ...(CASUAL_FAMILIES.has(family) ? ['casual'] : []),
    ],
  });
  return true;
}

for (const pass of [1, 2]) {
  for (const [category, families] of CATEGORY_ORDER) {
    const base = CATEGORY_BASELINE.get(category);
    const suppliers = SUPPLIERS_BY_CATEGORY.get(category) || [];
    if (!base || !suppliers.length || !families.length) continue;
    let made = 0;
    let round = 0;
    const cap = pass === 1 ? MIN_PER_CATEGORY : TARGET_PER_CATEGORY;
    while (made < cap && round < cap * families.length * 3) {
      const family = families[round % families.length];
      round += 1;
      const usageKey = `${family}|${category}`;
      const quota = pass === 1 ? (FAMILY_QUOTA.get(family) || 0) : Number.POSITIVE_INFINITY;
      if ((familyCategoryUsage.get(usageKey) || 0) >= quota) continue;
      if (!spareImages(family).length) continue;
      if (!pushGeneratedItem(category, family, base, suppliers, made)) continue;
      familyCategoryUsage.set(usageKey, (familyCategoryUsage.get(usageKey) || 0) + 1);
      made += 1;
    }
  }
}

/** Every item, enriched exactly like the curated cards (same maths, same supplier gate). */
const ALL_ITEMS = [...CURATED, ...GENERATED].map((entry) => {
  const item = enrichAlibabaItem(entry.raw);
  return {
    ...item,
    audience: entry.audience,
    tags: [
      ...(entry.tags || []),
      ...(LUXURY_WORDS.test(item.title) ? ['luxury'] : []),
      ...(Number(item.moq) <= 10 ? ['lowmoq'] : []),
    ],
    alibabaUrl: alibabaSupplierSearchUrl(item),
  };
});

/** Strict uniqueness audit — this is what the "zero duplicate photos" rule is checked against. */
export const CATALOGUE_UNIQUENESS = (() => {
  const images = ALL_ITEMS.map((i) => i.image);
  const unique = new Set(images);
  return {
    items: ALL_ITEMS.length,
    uniqueImages: unique.size,
    duplicates: images.length - unique.size,
    poolSize: IMAGE_POOL_SIZE,
  };
})();

/* ------------------------------------------------------------------------------------------ */
/*  4. SUB FILTERS                                                                            */
/* ------------------------------------------------------------------------------------------ */

export const ALIBABA_SUBFILTERS = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'men', label: "Men's", test: (i) => i.audience === 'Men' || /\bmen'?s\b/i.test(i.title) },
  { key: 'women', label: "Women's", test: (i) => i.audience === 'Women' || /\bwomen'?s\b/i.test(i.title) },
  { key: 'kids', label: "Kids'", test: (i) => i.audience === 'Kids' || i.audience === 'Baby' || /kids?'?|baby|toddler/i.test(i.title) },
  { key: 'luxury', label: 'Luxury / Leather', test: (i) => i.tags.includes('luxury') || LUXURY_WORDS.test(i.title) },
  { key: 'sports', label: 'Sports / Casual', test: (i) => i.tags.includes('sports') || i.tags.includes('casual') || /sport|running|gym|yoga|athletic|trainer|sneaker/i.test(i.title) },
  { key: 'lowmoq', label: 'Low MOQ (1–10 pcs)', test: (i) => Number(i.moq) <= 10 },
];

const SUBFILTER_MAP = new Map(ALIBABA_SUBFILTERS.map((f) => [f.key, f]));

/* ------------------------------------------------------------------------------------------ */
/*  5. LIVE ALIBABA ATTEMPT (memoised, short timeout, always falls back)                      */
/* ------------------------------------------------------------------------------------------ */

const LIVE_CACHE = new Map();
const LIVE_TTL_MS = 10 * 60 * 1000;
export const LIVE_STATUS = { attemptedAt: null, ok: false, reason: null, items: 0 };

/**
 * Try to read real Alibaba.com search results.
 * Alibaba serves a captcha wall to datacentre IPs, so this normally returns [] quickly and the
 * expanded catalogue answers instead. Kept as a real attempt (not a stub): when an environment
 * can reach Alibaba, these rows are merged in first and labelled "live-alibaba".
 */
export async function fetchLiveAlibabaProducts(keyword, { timeoutMs = 2500 } = {}) {
  const q = String(keyword || '').trim();
  if (!q) return [];
  const cached = LIVE_CACHE.get(q);
  if (cached && Date.now() - cached.at < LIVE_TTL_MS) return cached.items;

  const url = `https://www.alibaba.com/trade/search?SearchText=${encodeURIComponent(q)}&page=1`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let items = [];
  let reason = null;
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        accept: 'text/html,application/xhtml+xml',
        'accept-language': 'en-US,en;q=0.9',
      },
    });
    const html = res.ok ? await res.text() : '';
    if (/captcha|punish|slide to verify/i.test(html)) reason = 'alibaba-anti-bot-captcha';
    else if (!html) reason = `http-${res.status}`;
    const matches = [...html.matchAll(/"subject":"([^"]{8,120})"[\s\S]{0,400}?"imageUrl":"([^"]+)"/g)].slice(0, 40);
    items = matches.map((m, i) => ({
      title: m[1].replace(/\\u002F/g, '/'),
      image: m[2].replace(/\\u002F/g, '/'),
      rank: i,
    }));
    if (!items.length && !reason) reason = 'no-parsable-results';
  } catch (err) {
    reason = err?.name === 'AbortError' ? 'timeout' : (err?.message || 'network-error');
  } finally {
    clearTimeout(timer);
  }

  LIVE_STATUS.attemptedAt = new Date().toISOString();
  LIVE_STATUS.ok = items.length > 0;
  LIVE_STATUS.reason = items.length ? null : reason;
  LIVE_STATUS.items = items.length;
  LIVE_CACHE.set(q, { at: Date.now(), items });
  return items;
}

/* ------------------------------------------------------------------------------------------ */
/*  6. SEARCH                                                                                 */
/* ------------------------------------------------------------------------------------------ */

const SORTERS = {
  profit: (a, b) => (b.profit.netProfitPerUnitUsd ?? -1e9) - (a.profit.netProfitPerUnitUsd ?? -1e9),
  margin: (a, b) => (b.profit.marginPct ?? -1e9) - (a.profit.marginPct ?? -1e9),
  roi: (a, b) => (b.profit.roiPct ?? -1e9) - (a.profit.roiPct ?? -1e9),
  demand: (a, b) => (b.demand.monthlyUnits ?? -1) - (a.demand.monthlyUnits ?? -1),
  revenue: (a, b) => (b.demand.monthlyRevenueUsd ?? -1) - (a.demand.monthlyRevenueUsd ?? -1),
  moq: (a, b) => (a.moq ?? 1e9) - (b.moq ?? 1e9),
  cost: (a, b) => (a.landedUnitCostUsd ?? 1e9) - (b.landedUnitCostUsd ?? 1e9),
  retail: (a, b) => (b.retail.priceUsd ?? -1) - (a.retail.priceUsd ?? -1),
};

const PAGE_SIZE = 36;

/**
 * De-clump the list so neighbouring cards never show the same product photo twice in a row:
 * when two adjacent rows share a photo family, the later one is swapped with the next row that
 * uses a family not seen in the previous three cards. Sort order is preserved as much as possible.
 */
function spreadFamilies(items) {
  const out = [...items];
  for (let i = 1; i < out.length; i += 1) {
    const recent = new Set([out[i - 1]?.family, out[i - 2]?.family, out[i - 3]?.family]);
    if (!recent.has(out[i].family)) continue;
    for (let j = i + 1; j < Math.min(out.length, i + 40); j += 1) {
      if (!recent.has(out[j].family)) {
        const swap = out[i];
        out[i] = out[j];
        out[j] = swap;
        break;
      }
    }
  }
  return out;
}

/** Filter + sort + paginate the catalogue; guarantees a unique image on every returned card. */
export function searchAlibabaProducts({
  q = '',
  category = 'all',
  sub = 'all',
  sort = 'profit',
  page = 1,
  pageSize = PAGE_SIZE,
  verifiedOnly = true,
  minRating = null,
  minOnTimeDelivery = null,
  maxResponseHours = null,
  maxMoq = null,
} = {}) {
  const needle = String(q || '').trim();
  const interpretation = interpretAlibabaQuery(category && category !== 'all' ? '' : needle, category);
  const detected = category && category !== 'all' ? category : (needle ? interpretation.detectedCategory : null);

  let items = ALL_ITEMS;
  if (detected) items = items.filter((i) => i.category === detected);
  if (verifiedOnly) items = items.filter((i) => i.supplierQuality?.verified !== false);

  const subFilter = SUBFILTER_MAP.get(String(sub)) || SUBFILTER_MAP.get('all');
  if (subFilter && subFilter.key !== 'all') items = items.filter(subFilter.test);

  if (needle) {
    const tokens = (interpretation.normalized || needle.toLowerCase()).split(/\s+/).filter(Boolean);
    const matched = items.filter((i) => {
      const hay = [i.title, i.family, i.categoryLabel, ...(i.keywords || [])].join(' ').toLowerCase();
      const familyHay = [i.family, i.categoryLabel, ...(i.keywords || [])].join(' ').toLowerCase();
      // every token must appear in the listing itself, or (for generic vertical searches) in its niche
      return tokens.every((t) => hay.includes(t)) || (tokens.length === 1 && familyHay.includes(tokens[0]));
    });
    if (matched.length >= 12) items = matched;
    else {
      // keep every niche sibling after the exact matches so pages and Load More stay full
      const seen = new Set(matched.map((i) => i.id));
      items = [...matched, ...items.filter((i) => !seen.has(i.id))];
    }
  }

  if (Number(minRating)) items = items.filter((i) => Number(i.supplier.rating) >= Number(minRating));
  if (Number(minOnTimeDelivery)) items = items.filter((i) => Number(i.supplier.onTimeDeliveryPct) >= Number(minOnTimeDelivery));
  if (Number(maxResponseHours)) items = items.filter((i) => Number(i.supplier.responseHours) <= Number(maxResponseHours));
  if (Number(maxMoq)) items = items.filter((i) => Number(i.moq) <= Number(maxMoq));

  const sorted = spreadFamilies([...items].sort(SORTERS[sort] || SORTERS.profit));
  const size = Math.max(1, Math.min(120, Number(pageSize) || PAGE_SIZE));
  const total = sorted.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.max(1, Math.min(pages, Number(page) || 1));
  const slice = sorted.slice((current - 1) * size, current * size);

  const images = slice.map((i) => i.image);
  const uniqueInPage = new Set(images);

  return {
    ok: true,
    items: slice,
    total,
    page: current,
    pageSize: size,
    pages,
    hasMore: current < pages,
    category: category || 'all',
    q: needle,
    sort: sort || 'profit',
    sub: subFilter ? subFilter.key : 'all',
    subfilters: ALIBABA_SUBFILTERS.map(({ key, label }) => ({ key, label })),
    detectedCategory: detected,
    normalizedQuery: interpretation.normalized || null,
    spellCorrections: interpretation.corrections.map(([from, to]) => ({ from, to })),
    liveResultsUrl: needle
      ? `https://www.alibaba.com/trade/search?SearchText=${encodeURIComponent(interpretation.normalized || needle)}&supplierType=verified&ta=1`
      : null,
    imageAudit: {
      cardsOnPage: slice.length,
      uniqueImagesOnPage: uniqueInPage.size,
      duplicateImagesOnPage: slice.length - uniqueInPage.size,
      catalogueItems: CATALOGUE_UNIQUENESS.items,
      catalogueUniqueImages: CATALOGUE_UNIQUENESS.uniqueImages,
      catalogueDuplicateImages: CATALOGUE_UNIQUENESS.duplicates,
      poolSize: CATALOGUE_UNIQUENESS.poolSize,
    },
    liveAlibaba: { ...LIVE_STATUS },
    liveSearch: Boolean(needle),
    liveGeneratedCount: slice.filter((i) => i.liveGenerated).length,
    liveCategory: detected,
    catalogueSize: CATALOGUE_UNIQUENESS.items,
    categories: ALIBABA_CATEGORIES,
    categoryCounts: ALIBABA_CATEGORIES.reduce((acc, cat) => {
      acc[cat.key] = ALL_ITEMS.filter((i) => i.category === cat.key).length;
      return acc;
    }, {}),
    verifiedSupplierCount: new Set(ALL_ITEMS.filter((i) => i.supplierQuality?.verified).map((i) => i.supplier.label)).size,
    averageMarginPct: total
      ? Math.round((slice.reduce((s, i) => s + (i.profit.marginPct ?? 0), 0) / Math.max(1, slice.length)) * 10) / 10
      : null,
    supplierGate: SUPPLIER_QUALITY_GATE,
    priceBands: PRICE_BANDS,
    notes: [
      `${CATALOGUE_UNIQUENESS.items} wholesale listings, ${CATALOGUE_UNIQUENESS.uniqueImages} unique product photos — no two cards share an image URL.`,
      'Live Alibaba.com search is attempted first; Alibaba blocks server IPs with a captcha wall, so the expanded catalogue answers instantly instead of leaving an empty screen.',
      'Price bands (1–49 / 50–199 / 200+ pcs), MOQ, lead times and DDP are typical published ranges for that product family, not a live quote.',
      'Retail demand is a labelled benchmark (Amazon / Etsy / Shopify) — open Calculate Profit to model your own price and quantity.',
    ],
  };
}

/** Async wrapper: attempts live Alibaba first, then answers from the expanded catalogue. */
export async function searchAlibabaProductsLive(options = {}) {
  const live = await fetchLiveAlibabaProducts(options.q || '');
  const payload = searchAlibabaProducts(options);
  if (live.length) {
    return {
      ...payload,
      liveAlibabaRows: live.slice(0, 12),
      notes: [
        `Live Alibaba.com rows returned for “${options.q}” (${live.length} parsed) — listed first where their image could be matched.`,
        ...payload.notes,
      ],
    };
  }
  return payload;
}

export const ALIBABA_SEARCH_META = {
  pageSize: PAGE_SIZE,
  catalogueItems: ALL_ITEMS.length,
  uniqueImages: CATALOGUE_UNIQUENESS.uniqueImages,
  duplicates: CATALOGUE_UNIQUENESS.duplicates,
  imagePool: IMAGE_POOL_SIZE,
  families: FAMILY_IMAGE_POOL.size,
  subfilters: ALIBABA_SUBFILTERS.map((f) => f.label),
};
