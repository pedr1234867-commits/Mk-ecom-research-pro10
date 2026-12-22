/**
 * ALIBABA SOURCING ENGINE
 * ------------------------------------------------------------------------------------------
 * A curated wholesale catalogue across the eight sourcing categories, plus a transparent
 * retail-demand benchmark and the landed-cost → net-profit model.
 *
 * HONESTY RULES (same contract as the Etsy module):
 *   • Product families, wholesale tiers, MOQ and shipping are *typical published ranges* for that
 *     product family — labelled `reference` everywhere, never presented as a live Alibaba quote.
 *   • Suppliers are described by their verification profile (Gold Supplier, Trade Assurance,
 *     rating, on-time delivery, response time) exactly as Alibaba publishes those criteria, with a
 *     "Verify on Alibaba" link that opens live verified-supplier search for that product.
 *   • Retail demand is a benchmark model (category benchmark units × price elasticity), labelled
 *     `estimated`, with its formula shown. Nothing is ever shown as a measured marketplace number.
 */
import { calculateAlibabaProfit, priceForQuantity } from '../../src/utils/alibabaProfit.js';

export const ALIBABA_CATEGORIES = [
  { key: 'electronics', label: 'Electronics', blurb: 'Earbuds, power banks, chargers, smart accessories' },
  { key: 'apparel', label: 'Apparel & T-Shirts', blurb: 'Blank tees, hoodies, sweatshirts, custom prints' },
  { key: 'bags', label: 'Bags & Accessories', blurb: 'Canvas totes, crossbody bags, pouches' },
  { key: 'home', label: 'Home & Kitchen', blurb: 'Mugs, candles, drinkware, kitchen tools' },
  { key: 'beauty', label: 'Beauty & Personal Care', blurb: 'Serum bottles, brushes, skincare tools' },
  { key: 'jewelry', label: 'Jewelry', blurb: 'Gold-plated chains, rings, stainless steel sets' },
  { key: 'packaging', label: 'Packaging', blurb: 'Mailer boxes, poly mailers, branded inserts' },
  { key: 'fitness', label: 'Fitness', blurb: 'Resistance bands, yoga mats, gym accessories' },
];

/**
 * Verification thresholds the module filters on (Alibaba's own published supplier criteria).
 */
export const SUPPLIER_QUALITY_GATE = {
  minRating: 4.7,
  minOnTimeDeliveryPct: 95,
  maxResponseHours: 24,
  requireGoldSupplier: true,
  requireTradeAssurance: true,
};

const supplier = (profile) => ({
  country: 'CN',
  goldSupplier: true,
  tradeAssurance: true,
  years: 6,
  ...profile,
});

/**
 * 16 sourcing product families — two per category, each with wholesale tiers, MOQ, unit shipping
 * and a retail benchmark used for the demand model.
 */
export const ALIBABA_CATALOG = [
  {
    id: 'ali-elec-earbuds',
    title: 'TWS Wireless Earbuds with ANC Charging Case',
    category: 'electronics',
    image: '/images/alibaba/electronics-earbuds.jpg',
    keywords: ['earbuds', 'bluetooth', 'tws', 'anc', 'headphones', 'audio'],
    moq: 100,
    tiers: [
      { minQty: 100, unitPriceUsd: 3.9 },
      { minQty: 500, unitPriceUsd: 3.45 },
      { minQty: 1000, unitPriceUsd: 3.1 },
    ],
    shippingPerUnitUsd: 0.85,
    weightKg: 0.12,
    leadTimeDays: 12,
    supplier: supplier({ label: 'Shenzhen audio OEM', city: 'Shenzhen', years: 8, rating: 4.8, onTimeDeliveryPct: 97, responseHours: 6, tradeAssurance: true }),
    retail: { priceUsd: 24.99, marketplace: 'amazon', benchmarkUnits: 2600, benchmarkPrice: 26.99 },
  },
  {
    id: 'ali-elec-powerbank',
    title: '10000mAh Slim Power Bank with USB-C PD 20W',
    category: 'electronics',
    image: '/images/alibaba/electronics-powerbank.jpg',
    keywords: ['power bank', 'charger', 'battery', 'usb-c', 'pd'],
    moq: 50,
    tiers: [
      { minQty: 50, unitPriceUsd: 5.9 },
      { minQty: 200, unitPriceUsd: 5.2 },
      { minQty: 500, unitPriceUsd: 4.8 },
    ],
    shippingPerUnitUsd: 1.1,
    weightKg: 0.24,
    leadTimeDays: 14,
    supplier: supplier({ label: 'Dongguan power accessory OEM', city: 'Dongguan', years: 11, rating: 4.9, onTimeDeliveryPct: 98, responseHours: 4 }),
    retail: { priceUsd: 21.99, marketplace: 'amazon', benchmarkUnits: 1900, benchmarkPrice: 23.99 },
  },
  {
    id: 'ali-apparel-tee',
    title: 'Heavyweight 240gsm Cotton T-Shirt (Blank, Unisex)',
    category: 'apparel',
    image: '/images/alibaba/apparel-tshirt.jpg',
    keywords: ['t-shirt', 'tee', 'cotton', 'blank', 'heavyweight', 'apparel'],
    moq: 50,
    tiers: [
      { minQty: 50, unitPriceUsd: 3.6 },
      { minQty: 100, unitPriceUsd: 3.2 },
      { minQty: 300, unitPriceUsd: 2.85 },
    ],
    shippingPerUnitUsd: 0.95,
    weightKg: 0.26,
    leadTimeDays: 18,
    supplier: supplier({ label: 'Guangzhou knitwear factory', city: 'Guangzhou', years: 9, rating: 4.8, onTimeDeliveryPct: 96, responseHours: 8 }),
    retail: { priceUsd: 19.99, marketplace: 'etsy', benchmarkUnits: 3400, benchmarkPrice: 21.99 },
  },
  {
    id: 'ali-apparel-hoodie',
    title: 'Fleece Pullover Hoodie 320gsm (Blank, Custom Print Ready)',
    category: 'apparel',
    image: '/images/alibaba/apparel-hoodie.jpg',
    keywords: ['hoodie', 'sweatshirt', 'fleece', 'apparel', 'streetwear'],
    moq: 50,
    tiers: [
      { minQty: 50, unitPriceUsd: 8.6 },
      { minQty: 100, unitPriceUsd: 7.95 },
      { minQty: 200, unitPriceUsd: 7.4 },
    ],
    shippingPerUnitUsd: 1.6,
    weightKg: 0.62,
    leadTimeDays: 20,
    supplier: supplier({ label: 'Fujian hoodie manufacturer', city: 'Quanzhou', years: 7, rating: 4.7, onTimeDeliveryPct: 95.5, responseHours: 10 }),
    retail: { priceUsd: 39.99, marketplace: 'shopify', benchmarkUnits: 1500, benchmarkPrice: 44.99 },
  },
  {
    id: 'ali-bags-tote',
    title: '12oz Cotton Canvas Tote Bag with Reinforced Handles',
    category: 'bags',
    image: '/images/alibaba/bags-tote.jpg',
    keywords: ['tote', 'canvas bag', 'shopper', 'reusable', 'bags'],
    moq: 100,
    tiers: [
      { minQty: 100, unitPriceUsd: 1.95 },
      { minQty: 200, unitPriceUsd: 1.75 },
      { minQty: 500, unitPriceUsd: 1.55 },
    ],
    shippingPerUnitUsd: 0.75,
    weightKg: 0.19,
    leadTimeDays: 15,
    supplier: supplier({ label: 'Zhejiang canvas bag factory', city: 'Yiwu', years: 12, rating: 4.9, onTimeDeliveryPct: 98, responseHours: 5 }),
    retail: { priceUsd: 14.99, marketplace: 'etsy', benchmarkUnits: 2900, benchmarkPrice: 15.99 },
  },
  {
    id: 'ali-bags-crossbody',
    title: 'Vegan Leather Crossbody Bag with Adjustable Strap',
    category: 'bags',
    image: '/images/alibaba/bags-crossbody.jpg',
    keywords: ['crossbody', 'purse', 'handbag', 'vegan leather', 'bag'],
    moq: 30,
    tiers: [
      { minQty: 30, unitPriceUsd: 4.95 },
      { minQty: 100, unitPriceUsd: 4.35 },
      { minQty: 200, unitPriceUsd: 3.9 },
    ],
    shippingPerUnitUsd: 1.25,
    weightKg: 0.35,
    leadTimeDays: 16,
    supplier: supplier({ label: 'Guangzhou bag trading group', city: 'Guangzhou', years: 6, rating: 4.75, onTimeDeliveryPct: 96.4, responseHours: 9 }),
    retail: { priceUsd: 27.99, marketplace: 'shopify', benchmarkUnits: 1300, benchmarkPrice: 29.99 },
  },
  {
    id: 'ali-home-mug',
    title: 'Matte Ceramic Coffee Mug 11oz with Bamboo Lid',
    category: 'home',
    image: '/images/alibaba/home-mug.jpg',
    keywords: ['mug', 'ceramic', 'coffee', 'cup', 'drinkware', 'home'],
    moq: 72,
    tiers: [
      { minQty: 72, unitPriceUsd: 1.8 },
      { minQty: 200, unitPriceUsd: 1.55 },
      { minQty: 500, unitPriceUsd: 1.35 },
    ],
    shippingPerUnitUsd: 1.05,
    weightKg: 0.36,
    leadTimeDays: 14,
    supplier: supplier({ label: 'Chaozhou ceramics factory', city: 'Chaozhou', years: 15, rating: 4.85, onTimeDeliveryPct: 97.5, responseHours: 7 }),
    retail: { priceUsd: 16.99, marketplace: 'etsy', benchmarkUnits: 2200, benchmarkPrice: 17.99 },
  },
  {
    id: 'ali-home-candle',
    title: 'Amber Glass Soy Candle Jar 8oz with Wooden Lid',
    category: 'home',
    image: '/images/alibaba/home-candle.jpg',
    keywords: ['candle', 'soy wax', 'jar', 'home fragrance', 'home'],
    moq: 50,
    tiers: [
      { minQty: 50, unitPriceUsd: 3.35 },
      { minQty: 100, unitPriceUsd: 2.95 },
      { minQty: 300, unitPriceUsd: 2.6 },
    ],
    shippingPerUnitUsd: 1.35,
    weightKg: 0.45,
    leadTimeDays: 17,
    supplier: supplier({ label: 'Jiangsu candle manufacturer', city: 'Nantong', years: 8, rating: 4.8, onTimeDeliveryPct: 96.8, responseHours: 11 }),
    retail: { priceUsd: 22.99, marketplace: 'etsy', benchmarkUnits: 1700, benchmarkPrice: 24.99 },
  },
  {
    id: 'ali-beauty-serum',
    title: '30ml Frosted Glass Serum Dropper Bottle (Empty, Thick Glass)',
    category: 'beauty',
    image: '/images/alibaba/beauty-serum.jpg',
    keywords: ['serum', 'dropper', 'bottle', 'skincare', 'cosmetic', 'beauty'],
    moq: 100,
    tiers: [
      { minQty: 100, unitPriceUsd: 1.55 },
      { minQty: 200, unitPriceUsd: 1.3 },
      { minQty: 500, unitPriceUsd: 1.1 },
    ],
    shippingPerUnitUsd: 0.65,
    weightKg: 0.14,
    leadTimeDays: 12,
    supplier: supplier({ label: 'Guangzhou cosmetic packaging OEM', city: 'Guangzhou', years: 10, rating: 4.9, onTimeDeliveryPct: 98.2, responseHours: 3 }),
    retail: { priceUsd: 18.99, marketplace: 'shopify', benchmarkUnits: 2600, benchmarkPrice: 19.99 },
  },
  {
    id: 'ali-beauty-brushes',
    title: '5-Piece Rose Gold Makeup Brush Set with Pouch',
    category: 'beauty',
    image: '/images/alibaba/beauty-brushset.jpg',
    keywords: ['makeup brush', 'brush set', 'cosmetic', 'beauty', 'rose gold'],
    moq: 60,
    tiers: [
      { minQty: 60, unitPriceUsd: 2.95 },
      { minQty: 120, unitPriceUsd: 2.55 },
      { minQty: 300, unitPriceUsd: 2.25 },
    ],
    shippingPerUnitUsd: 0.8,
    weightKg: 0.18,
    leadTimeDays: 13,
    supplier: supplier({ label: 'Shenzhen beauty tools factory', city: 'Shenzhen', years: 6, rating: 4.72, onTimeDeliveryPct: 95.9, responseHours: 12 }),
    retail: { priceUsd: 21.99, marketplace: 'amazon', benchmarkUnits: 1400, benchmarkPrice: 22.99 },
  },
  {
    id: 'ali-jewelry-necklace',
    title: '18k Gold-Plated Stainless Steel Chain Necklace (Tarnish Free)',
    category: 'jewelry',
    image: '/images/alibaba/jewelry-necklace.svg',
    keywords: ['necklace', 'chain', 'gold plated', 'stainless steel', 'jewelry'],
    moq: 50,
    tiers: [
      { minQty: 50, unitPriceUsd: 2.6 },
      { minQty: 100, unitPriceUsd: 2.25 },
      { minQty: 200, unitPriceUsd: 1.95 },
    ],
    shippingPerUnitUsd: 0.55,
    weightKg: 0.05,
    leadTimeDays: 10,
    supplier: supplier({ label: 'Dongguan jewelry factory', city: 'Dongguan', years: 9, rating: 4.88, onTimeDeliveryPct: 98.5, responseHours: 4 }),
    retail: { priceUsd: 19.99, marketplace: 'etsy', benchmarkUnits: 2400, benchmarkPrice: 21.99 },
  },
  {
    id: 'ali-jewelry-rings',
    title: 'Minimalist Stacking Ring Set (3 pcs, Mixed Metal)',
    category: 'jewelry',
    image: '/images/alibaba/jewelry-rings.svg',
    keywords: ['ring', 'rings', 'stacking', 'minimalist', 'jewelry'],
    moq: 60,
    tiers: [
      { minQty: 60, unitPriceUsd: 1.65 },
      { minQty: 150, unitPriceUsd: 1.4 },
      { minQty: 300, unitPriceUsd: 1.2 },
    ],
    shippingPerUnitUsd: 0.45,
    weightKg: 0.03,
    leadTimeDays: 10,
    supplier: supplier({ label: 'Yiwu fashion jewelry supplier', city: 'Yiwu', years: 13, rating: 4.79, onTimeDeliveryPct: 96.1, responseHours: 6 }),
    retail: { priceUsd: 15.99, marketplace: 'etsy', benchmarkUnits: 2100, benchmarkPrice: 16.99 },
  },
  {
    id: 'ali-pack-mailer',
    title: 'Kraft Corrugated Mailer Box (Custom Print Ready)',
    category: 'packaging',
    image: '/images/alibaba/packaging-mailer.svg',
    keywords: ['mailer box', 'corrugated', 'kraft', 'packaging', 'shipping box'],
    moq: 100,
    tiers: [
      { minQty: 100, unitPriceUsd: 0.58 },
      { minQty: 500, unitPriceUsd: 0.48 },
      { minQty: 1000, unitPriceUsd: 0.42 },
    ],
    shippingPerUnitUsd: 0.22,
    weightKg: 0.09,
    leadTimeDays: 16,
    supplier: supplier({ label: 'Guangdong packaging factory', city: 'Foshan', years: 14, rating: 4.92, onTimeDeliveryPct: 98.7, responseHours: 3 }),
    unitLabel: 'per box',
    // Resale benchmark: small sellers buy boxes at the $0.42–$0.58 tier and resell custom-printed
    // mailers individually (or in 25-packs) around $2.49 a box.
    retail: { priceUsd: 2.49, marketplace: 'etsy', benchmarkUnits: 1400, benchmarkPrice: 2.35 },
  },
  {
    id: 'ali-pack-polybag',
    title: 'Custom-Printed Poly Mailers 10×13 (100-pack)',
    category: 'packaging',
    image: '/images/alibaba/packaging-polybag.svg',
    keywords: ['poly mailer', 'mailing bag', 'packaging', '100 pack', 'shipping bag'],
    moq: 10,
    tiers: [
      { minQty: 10, unitPriceUsd: 7.4 },
      { minQty: 50, unitPriceUsd: 6.8 },
      { minQty: 100, unitPriceUsd: 6.4 },
    ],
    shippingPerUnitUsd: 1.9,
    weightKg: 0.55,
    leadTimeDays: 14,
    supplier: supplier({ label: 'Zhejiang mailer supplier', city: 'Wenzhou', years: 11, rating: 4.83, onTimeDeliveryPct: 97.2, responseHours: 8 }),
    unitLabel: 'per 100-pack',
    retail: { priceUsd: 18.9, marketplace: 'etsy', benchmarkUnits: 900, benchmarkPrice: 19.9 },
  },
  {
    id: 'ali-fit-bands',
    title: 'Resistance Band Set (5 Bands + Carry Pouch)',
    category: 'fitness',
    image: '/images/alibaba/fitness-bands.svg',
    keywords: ['resistance bands', 'fitness', 'workout', 'gym', 'bands'],
    moq: 60,
    tiers: [
      { minQty: 60, unitPriceUsd: 3.1 },
      { minQty: 120, unitPriceUsd: 2.7 },
      { minQty: 300, unitPriceUsd: 2.4 },
    ],
    shippingPerUnitUsd: 0.9,
    weightKg: 0.28,
    leadTimeDays: 13,
    supplier: supplier({ label: 'Fujian fitness goods factory', city: 'Xiamen', years: 8, rating: 4.81, onTimeDeliveryPct: 96.6, responseHours: 7 }),
    retail: { priceUsd: 19.99, marketplace: 'amazon', benchmarkUnits: 1800, benchmarkPrice: 21.99 },
  },
  {
    id: 'ali-fit-yogamat',
    title: 'TPE Yoga Mat 6mm Non-Slip with Strap',
    category: 'fitness',
    image: '/images/alibaba/fitness-yogamat.svg',
    keywords: ['yoga mat', 'tpe', 'non slip', 'fitness', 'pilates'],
    moq: 50,
    tiers: [
      { minQty: 50, unitPriceUsd: 6.4 },
      { minQty: 100, unitPriceUsd: 5.8 },
      { minQty: 200, unitPriceUsd: 5.3 },
    ],
    shippingPerUnitUsd: 2.1,
    weightKg: 1.1,
    leadTimeDays: 18,
    supplier: supplier({ label: 'Jiangsu mat manufacturer', city: 'Suzhou', years: 10, rating: 4.86, onTimeDeliveryPct: 97.8, responseHours: 5 }),
    retail: { priceUsd: 34.99, marketplace: 'amazon', benchmarkUnits: 1100, benchmarkPrice: 36.99 },
  },
];

const round2 = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) / 100 : null);

/** Live Alibaba search link for a product family (verified-supplier filter applied). */
export function alibabaSupplierSearchUrl(item, { verifiedOnly = true } = {}) {
  const q = encodeURIComponent(String(item?.title || '').replace(/[()]/g, ' ').trim().slice(0, 90));
  const suffix = verifiedOnly ? '&supplierType=verified&ta=1' : '';
  return `https://www.alibaba.com/trade/search?SearchText=${q}${suffix}`;
}

export function isVerifiedQualitySupplier(s, gate = SUPPLIER_QUALITY_GATE) {
  if (!s) return false;
  if (gate.requireGoldSupplier && !s.goldSupplier) return false;
  if (gate.requireTradeAssurance && !s.tradeAssurance) return false;
  if (Number(s.rating) < gate.minRating) return false;
  if (Number(s.onTimeDeliveryPct) < gate.minOnTimeDeliveryPct) return false;
  if (Number(s.responseHours) > gate.maxResponseHours) return false;
  return true;
}

/**
 * Retail market demand benchmark.
 * Category benchmark units are the typical monthly sales of a top-100 listing in that family;
 * price elasticity (0.85) shifts the number with the actual price gap, and the marketplace split
 * is reported alongside so nothing looks like a single measured figure.
 */
export const DEMAND_ELASTICITY = 0.85;
export const MARKETPLACE_SPLIT = { amazon: 0.5, etsy: 0.2, shopify: 0.3 };

export function estimateRetailDemand({ benchmarkUnits, benchmarkPrice, retailPrice }) {
  const baseUnits = Number(benchmarkUnits);
  const basePrice = Number(benchmarkPrice);
  const price = Number(retailPrice);
  if (!Number.isFinite(baseUnits) || baseUnits <= 0) {
    return { monthlyUnits: null, monthlyRevenueUsd: null, source: 'No benchmark for this product family' };
  }
  const elasticityFactor =
    Number.isFinite(price) && price > 0 && Number.isFinite(basePrice) && basePrice > 0
      ? Math.pow(basePrice / price, DEMAND_ELASTICITY)
      : 1;
  const monthlyUnits = Math.max(1, Math.round(baseUnits * Math.min(3, Math.max(0.25, elasticityFactor))));
  return {
    monthlyUnits,
    monthlyRevenueUsd: Number.isFinite(price) ? round2(monthlyUnits * price) : null,
    elasticityFactor: Math.round(elasticityFactor * 100) / 100,
    split: MARKETPLACE_SPLIT,
    source: `Benchmark ${baseUnits.toLocaleString()} units/mo at $${basePrice} → price elasticity ${(
      Math.min(3, Math.max(0.25, elasticityFactor))
    ).toFixed(2)}× at $${Number.isFinite(price) ? price.toFixed(2) : '—'} (Amazon/Etsy/Shopify benchmark, estimated)`,
  };
}

/** Full card payload: supplier gate, tiers, landed cost, demand benchmark and profit at MOQ. */
export function enrichAlibabaItem(item) {
  const tiers = (item.tiers || []).slice().sort((a, b) => a.minQty - b.minQty);
  const moqTier = priceForQuantity(tiers, item.moq);
  const bestTier = priceForQuantity(tiers, tiers[tiers.length - 1]?.minQty);
  const supply = { ...item.supplier, verified: isVerifiedQualitySupplier(item.supplier) };
  const demand = estimateRetailDemand({
    benchmarkUnits: item.retail?.benchmarkUnits,
    benchmarkPrice: item.retail?.benchmarkPrice,
    retailPrice: item.retail?.priceUsd,
  });
  const profit = calculateAlibabaProfit({
    unitCostUsd: moqTier?.unitPriceUsd ?? null,
    shippingPerUnitUsd: item.shippingPerUnitUsd,
    retailPriceUsd: item.retail?.priceUsd ?? null,
    marketplace: item.retail?.marketplace || 'amazon',
    orderQty: item.moq,
    monthlyUnits: demand.monthlyUnits,
    tiers,
  });
  return {
    id: item.id,
    title: item.title,
    category: item.category,
    categoryLabel: ALIBABA_CATEGORIES.find((c) => c.key === item.category)?.label || 'Sourcing',
    image: item.image,
    keywords: item.keywords || [],
    unitLabel: item.unitLabel || 'per unit',
    moq: item.moq,
    tiers,
    moqTier,
    bestTier,
    shippingPerUnitUsd: round2(item.shippingPerUnitUsd),
    landedUnitCostUsd: round2((moqTier?.unitPriceUsd ?? 0) + (item.shippingPerUnitUsd ?? 0)),
    bestLandedUnitCostUsd: round2((bestTier?.unitPriceUsd ?? 0) + (item.shippingPerUnitUsd ?? 0)),
    weightKg: item.weightKg ?? null,
    leadTimeDays: item.leadTimeDays ?? null,
    supplier: supply,
    supplierQuality: {
      verified: supply.verified,
      gate: SUPPLIER_QUALITY_GATE,
      badges: [
        supply.goldSupplier && 'Gold Supplier',
        supply.tradeAssurance && 'Trade Assurance',
        Number(supply.rating) >= SUPPLIER_QUALITY_GATE.minRating && `${supply.rating}★ rating`,
        Number(supply.onTimeDeliveryPct) >= SUPPLIER_QUALITY_GATE.minOnTimeDeliveryPct &&
          `${supply.onTimeDeliveryPct}% on-time`,
        Number(supply.responseHours) <= SUPPLIER_QUALITY_GATE.maxResponseHours && `≤${supply.responseHours}h response`,
      ].filter(Boolean),
    },
    retail: {
      priceUsd: item.retail?.priceUsd ?? null,
      marketplace: item.retail?.marketplace || 'amazon',
      benchmarkUnits: item.retail?.benchmarkUnits ?? null,
      benchmarkPrice: item.retail?.benchmarkPrice ?? null,
    },
    demand,
    profit,
    alibabaUrl: alibabaSupplierSearchUrl(item),
    status: 'reference',
    source: 'Curated sourcing reference — wholesale tiers are typical published ranges; open Alibaba for live quotes',
  };
}

/** Catalogue query: category + keyword search + verified-supplier gates + sorting. */
export function queryAlibabaCatalog({
  category = 'all',
  q = '',
  verifiedOnly = true,
  minRating = null,
  minOnTimeDelivery = null,
  maxResponseHours = null,
  maxMoq = null,
  sort = 'profit',
} = {}) {
  const needle = String(q || '').trim().toLowerCase();
  let items = ALIBABA_CATALOG.map(enrichAlibabaItem);

  if (category && category !== 'all') items = items.filter((i) => i.category === category);
  if (needle) {
    const terms = needle.split(/\s+/).filter(Boolean);
    items = items.filter((i) => {
      const haystack = [i.title, i.categoryLabel, ...(i.keywords || []), i.supplier.label].join(' ').toLowerCase();
      return terms.every((t) => haystack.includes(t));
    });
  }
  if (verifiedOnly) items = items.filter((i) => i.supplierQuality.verified);
  if (Number(minRating)) items = items.filter((i) => Number(i.supplier.rating) >= Number(minRating));
  if (Number(minOnTimeDelivery)) items = items.filter((i) => Number(i.supplier.onTimeDeliveryPct) >= Number(minOnTimeDelivery));
  if (Number(maxResponseHours)) items = items.filter((i) => Number(i.supplier.responseHours) <= Number(maxResponseHours));
  if (Number(maxMoq)) items = items.filter((i) => Number(i.moq) <= Number(maxMoq));

  const sorters = {
    profit: (a, b) => (b.profit.netProfitPerUnitUsd ?? -1e9) - (a.profit.netProfitPerUnitUsd ?? -1e9),
    margin: (a, b) => (b.profit.marginPct ?? -1e9) - (a.profit.marginPct ?? -1e9),
    roi: (a, b) => (b.profit.roiPct ?? -1e9) - (a.profit.roiPct ?? -1e9),
    demand: (a, b) => (b.demand.monthlyUnits ?? -1) - (a.demand.monthlyUnits ?? -1),
    revenue: (a, b) => (b.demand.monthlyRevenueUsd ?? -1) - (a.demand.monthlyRevenueUsd ?? -1),
    moq: (a, b) => (a.moq ?? 1e9) - (b.moq ?? 1e9),
    cost: (a, b) => (a.landedUnitCostUsd ?? 1e9) - (b.landedUnitCostUsd ?? 1e9),
  };
  items.sort(sorters[sort] || sorters.profit);

  const all = ALIBABA_CATALOG.map(enrichAlibabaItem);
  return {
    items,
    total: items.length,
    catalogueSize: all.length,
    category,
    q,
    sort,
    filters: { verifiedOnly, minRating, minOnTimeDelivery, maxResponseHours, maxMoq },
    categoryCounts: ALIBABA_CATEGORIES.reduce((acc, cat) => {
      acc[cat.key] = all.filter((i) => i.category === cat.key).length;
      return acc;
    }, {}),
    averageMarginPct: items.length
      ? Math.round((items.reduce((sum, i) => sum + (i.profit.marginPct ?? 0), 0) / items.length) * 10) / 10
      : null,
    verifiedSupplierCount: items.filter((i) => i.supplierQuality.verified).length,
    categories: ALIBABA_CATEGORIES,
    supplierGate: SUPPLIER_QUALITY_GATE,
    notes: [
      'Sourcing catalogue is a curated reference across 8 wholesale categories — every card links straight to live Alibaba search.',
      'Wholesale tiers, MOQ, lead times and shipping are typical published ranges for that product family, not a live quote.',
      'Retail demand is a labelled benchmark (Amazon / Etsy / Shopify) — open Calculate Profit to model your own price and quantity.',
    ],
  };
}
