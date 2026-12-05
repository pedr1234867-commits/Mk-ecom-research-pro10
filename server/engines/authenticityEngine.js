/**
 * Automatic Counterfeit, Brand Authenticity & IP Risk Detection Engine
 *
 * Deep protection for Apple, Nike, and 40+ major brands with:
 * 1. Brand / Trademark & Product-Line Matching (e.g., AirPods, MagSafe, Air Jordan, Swoosh)
 * 2. Wholesale/Retail Price Anomaly Detection vs Known Authentic MSRP Floors
 * 3. Counterfeit / Replica / Gray-Market Signal Keyword Scanning
 * 4. Amazon Brand Gating / LOA / IP Complaint & Shopify DMCA / Payment Hold Risk
 */

export const PROTECTED_BRANDS = [
  {
    brand: 'Apple',
    tier: 'CRITICAL',
    amazonGated: true,
    requiresLOA: true,
    keywords: [
      'apple', 'airpods', 'airpod', 'iphone', 'ipad', 'macbook', 'magsafe',
      'apple watch', 'airtag', 'earpods', 'homepod', 'apple pencil', 'lightning cable',
    ],
    productFloors: [
      { match: /airpods\s*max/i, minAuthenticRetail: 420, minAuthenticWholesale: 320, label: 'AirPods Max' },
      { match: /airpods\s*pro/i, minAuthenticRetail: 169, minAuthenticWholesale: 135, label: 'AirPods Pro' },
      { match: /airpods/i, minAuthenticRetail: 89, minAuthenticWholesale: 70, label: 'AirPods' },
      { match: /apple\s*watch/i, minAuthenticRetail: 180, minAuthenticWholesale: 145, label: 'Apple Watch' },
      { match: /iphone/i, minAuthenticRetail: 350, minAuthenticWholesale: 280, label: 'iPhone' },
      { match: /airtag/i, minAuthenticRetail: 22, minAuthenticWholesale: 17, label: 'AirTag' },
      { match: /apple\s*pencil/i, minAuthenticRetail: 69, minAuthenticWholesale: 54, label: 'Apple Pencil' },
      { match: /magsafe/i, minAuthenticRetail: 29, minAuthenticWholesale: 20, label: 'MagSafe Charger' },
    ],
    enforcementNotes:
      'Apple strictly gates Amazon listings and enforces IP/trademark claims globally. Selling authentic Apple hardware requires direct Apple Authorized Reseller status (LOA). Third-party accessories using Lightning/MagSafe require Apple MFi certification.',
    shopifyRisk: 'High risk of Apple trademark takedown (DMCA/WIPO) and Shopify Payments reserve or account freeze if unauthorized.',
  },
  {
    brand: 'Nike',
    tier: 'CRITICAL',
    amazonGated: true,
    requiresLOA: true,
    keywords: [
      'nike', 'air jordan', 'jordan 1', 'jordan 4', 'air force 1', 'af1',
      'air max', 'nike dunk', 'dunk low', 'swoosh', 'dri-fit', 'vapormax', 'pegasus',
    ],
    productFloors: [
      { match: /air\s*jordan|jordan\s*[1-9]/i, minAuthenticRetail: 105, minAuthenticWholesale: 68, label: 'Air Jordan' },
      { match: /air\s*force\s*1|af1/i, minAuthenticRetail: 90, minAuthenticWholesale: 55, label: 'Air Force 1' },
      { match: /dunk|air\s*max/i, minAuthenticRetail: 90, minAuthenticWholesale: 55, label: 'Nike Dunk / Air Max' },
      { match: /nike/i, minAuthenticRetail: 28, minAuthenticWholesale: 16, label: 'Nike Apparel/Footwear' },
    ],
    enforcementNotes:
      'Nike is strictly brand-gated on Amazon and actively files counterfeit & trademark infringement claims. Nike ended wholesale distribution to most unauthorized 3P sellers; Alibaba/1688 "Nike" stock is almost universally counterfeit.',
    shopifyRisk: 'Extreme risk of Shopify Acceptable Use Policy (AUP) violation, Stripe/Shopify Payments termination, and customs seizure.',
  },
  {
    brand: 'Adidas',
    tier: 'HIGH',
    amazonGated: true,
    requiresLOA: true,
    keywords: ['adidas', 'yeezy', 'ultraboost', 'samba', 'gazelle', 'stan smith', 'superstar'],
    productFloors: [
      { match: /yeezy/i, minAuthenticRetail: 160, minAuthenticWholesale: 110, label: 'Adidas Yeezy' },
      { match: /samba|gazelle|ultraboost/i, minAuthenticRetail: 75, minAuthenticWholesale: 45, label: 'Adidas Footwear' },
    ],
    enforcementNotes: 'Adidas enforces strict brand gating on Amazon and requires authorized distributor invoices.',
    shopifyRisk: 'High counterfeit enforcement risk on Shopify & Meta/TikTok Ads.',
  },
  {
    brand: 'Dyson',
    tier: 'CRITICAL',
    amazonGated: true,
    requiresLOA: true,
    keywords: ['dyson', 'airwrap', 'supersonic', 'v15 detect', 'corralle', 'airstrait'],
    productFloors: [
      { match: /airwrap|airstrait/i, minAuthenticRetail: 420, minAuthenticWholesale: 310, label: 'Dyson Airwrap' },
      { match: /supersonic/i, minAuthenticRetail: 300, minAuthenticWholesale: 220, label: 'Dyson Supersonic' },
      { match: /dyson/i, minAuthenticRetail: 199, minAuthenticWholesale: 140, label: 'Dyson Appliance' },
    ],
    enforcementNotes: 'Dyson is one of the most heavily counterfeited appliance brands and aggressively enforces patents and trademarks.',
    shopifyRisk: 'Extreme risk of instant store takedown and payment processor ban.',
  },
  {
    brand: 'Sony',
    tier: 'HIGH',
    amazonGated: true,
    requiresLOA: true,
    keywords: ['sony', 'playstation', 'ps5', 'dualsense', 'wh-1000xm5', 'wh-1000xm4', 'bravia'],
    productFloors: [
      { match: /wh-1000xm/i, minAuthenticRetail: 220, minAuthenticWholesale: 165, label: 'Sony WH-1000XM' },
      { match: /ps5|playstation\s*5/i, minAuthenticRetail: 380, minAuthenticWholesale: 330, label: 'PlayStation 5' },
      { match: /dualsense/i, minAuthenticRetail: 55, minAuthenticWholesale: 42, label: 'DualSense Controller' },
    ],
    enforcementNotes: 'Sony Electronics & PlayStation are Amazon brand-gated and require authorized distribution.',
    shopifyRisk: 'High IP complaint risk on unauthorized listings.',
  },
  {
    brand: 'Samsung',
    tier: 'HIGH',
    amazonGated: true,
    requiresLOA: true,
    keywords: ['samsung', 'galaxy buds', 'galaxy watch', 'galaxy s24', 'galaxy s25', 'galaxy s26', 'samsung ssd'],
    productFloors: [
      { match: /galaxy\s*buds/i, minAuthenticRetail: 80, minAuthenticWholesale: 55, label: 'Galaxy Buds' },
      { match: /galaxy\s*watch/i, minAuthenticRetail: 150, minAuthenticWholesale: 110, label: 'Galaxy Watch' },
    ],
    enforcementNotes: 'Samsung accessories, earbuds, and memory cards are heavily counterfeited; Amazon requires brand approval.',
    shopifyRisk: 'High counterfeit & trademark takedown risk.',
  },
  {
    brand: 'Luxury Fashion (Gucci / LV / Rolex / Chanel / Dior / Prada)',
    tier: 'CRITICAL',
    amazonGated: true,
    requiresLOA: true,
    keywords: ['gucci', 'louis vuitton', 'rolex', 'chanel', 'dior', 'prada', 'hermes', 'balenciaga', 'cartier', 'burberry'],
    productFloors: [
      { match: /rolex|cartier/i, minAuthenticRetail: 3000, minAuthenticWholesale: 2200, label: 'Luxury Watch' },
      { match: /gucci|louis vuitton|chanel|dior|prada|hermes/i, minAuthenticRetail: 250, minAuthenticWholesale: 180, label: 'Luxury Goods' },
    ],
    enforcementNotes: 'Luxury brands maintain closed distribution networks; unauthorized reselling triggers immediate counterfeit account suspension and legal action.',
    shopifyRisk: 'Immediate Shopify store shutdown and permanent payment processor blacklisting.',
  },
  {
    brand: 'Audio & Consumer Tech (Bose / JBL / Beats / Marshall / Anker / Logitech)',
    tier: 'HIGH',
    amazonGated: true,
    requiresLOA: true,
    keywords: ['bose', 'jbl', 'beats by dre', 'beats studio', 'beats solo', 'marshall speaker', 'logitech', 'anker', 'gopro', 'garmin'],
    productFloors: [
      { match: /bose|beats\s*studio/i, minAuthenticRetail: 140, minAuthenticWholesale: 95, label: 'Bose / Beats Audio' },
      { match: /jbl\s*(charge|flip|xtreme|boombox)/i, minAuthenticRetail: 65, minAuthenticWholesale: 42, label: 'JBL Speaker' },
    ],
    enforcementNotes: 'Major audio and tech brands are prime targets for China-sourced clones and strictly enforce Amazon IP complaints.',
    shopifyRisk: 'Moderate-to-high IP enforcement risk if sourcing outside authorized distributors.',
  },
  {
    brand: 'High-Enforcement Lifestyle (Stanley / Yeti / Lululemon / Ray-Ban / Oakley / Crocs / LEGO / Nintendo)',
    tier: 'HIGH',
    amazonGated: true,
    requiresLOA: true,
    keywords: ['stanley cup', 'stanley quencher', 'stanley', 'yeti', 'hydro flask', 'hydroflask', 'owala', 'lululemon', 'ray-ban', 'rayban', 'oakley', 'crocs', 'birkenstock', 'ugg', 'lego', 'nintendo', 'otterbox', 'supreme', 'north face', 'patagonia'],
    productFloors: [
      { match: /stanley\s*quencher|stanley\s*cup/i, minAuthenticRetail: 30, minAuthenticWholesale: 19, label: 'Stanley Quencher' },
      { match: /ray-?ban|oakley/i, minAuthenticRetail: 95, minAuthenticWholesale: 55, label: 'Ray-Ban / Oakley' },
      { match: /lululemon/i, minAuthenticRetail: 48, minAuthenticWholesale: 30, label: 'Lululemon' },
    ],
    enforcementNotes: 'Known aggressive brand-protection teams (e.g., Yeti, OtterBox, Birkenstock, Stanley, Nintendo, LEGO) actively issue Amazon IP/counterfeit takedowns.',
    shopifyRisk: 'High risk of trademark takedown notices and ad account bans.',
  },
  {
    brand: 'Beauty & Personal Care Majors (CeraVe / Olaplex / La Roche-Posay / Dyson / Oral-B / Gillette / Philips)',
    tier: 'HIGH',
    amazonGated: true,
    requiresLOA: true,
    keywords: ['cerave', 'olaplex', 'la roche-posay', 'la roche posay', 'oral-b', 'gillette', 'philips sonicare', 'philips norelco', 'neutrogena', 'loreal', 'mac cosmetics', 'sephora', 'medicube', 'cosrx', 'laneige', 'the ordinary', 'anua', 'beauty of joseon', 'skin1004', 'round lab', 'torriden', 'dr. jart', 'dr jart', 'innisfree', 'sulwhasoo', 'glow recipe', 'paula\'s choice', 'cetaphil', 'la roche', 'skin ceuticals', 'skinceuticals', 'numbuzin', 'isntree', 'axis-y', 'haruharu', 'abib', 'mary&may', 'mixsoon', 'tirtir', 'celimax', 'eqqualberry', 'bioheal', 'mediheal', 'joseon'],
    productFloors: [
      { match: /olaplex/i, minAuthenticRetail: 24, minAuthenticWholesale: 14, label: 'Olaplex' },
      { match: /philips\s*sonicare/i, minAuthenticRetail: 35, minAuthenticWholesale: 22, label: 'Philips Sonicare' },
      { match: /medicube|cosrx|laneige/i, minAuthenticRetail: 14, minAuthenticWholesale: 8, label: 'K-Beauty Skincare' },
    ],
    enforcementNotes: 'Topical/beauty & personal care brands are strictly gated on Amazon due to safety, expiration, and high counterfeit rates.',
    shopifyRisk: 'High liability & brand enforcement risk without verified distributor chain-of-custody.',
  },
  {
    brand: 'Kitchen & Home Appliance Brands (Ninja / Instant Pot / Keurig / Dyson / KitchenAid / Vitamix)',
    tier: 'HIGH',
    amazonGated: true,
    requiresLOA: true,
    keywords: ['ninja', 'nutri ninja', 'ninja foodi', 'instant pot', 'keurig', 'nespresso', 'kitchenaid', 'vitamix', 'breville', 'air fryer ninja', 'shark vacuum', 'bissell'],
    productFloors: [
      { match: /ninja/i, minAuthenticRetail: 69, minAuthenticWholesale: 45, label: 'Ninja Appliance' },
      { match: /instant\s*pot/i, minAuthenticRetail: 79, minAuthenticWholesale: 52, label: 'Instant Pot' },
    ],
    enforcementNotes: 'Ninja/SharkNinja, Instant Brands and Keurig run active Amazon brand gating plus utility-patent enforcement on appliance mechanisms.',
    shopifyRisk: 'High IP and design-patent risk for unlicensed appliance stock.',
  },
];

/**
 * Flat list of registered trademarks we always want to name explicitly in the UI.
 * PROTECTED_BRANDS above drives scoring; this list gives a clean, human brand name
 * for the amber "Registered Brand (IP Protected)" warning instead of a grouped label.
 */
export const REGISTERED_BRANDS = [
  { name: 'Apple', category: 'Consumer Tech', keywords: ['apple', 'airpods', 'airpod', 'iphone', 'ipad', 'macbook', 'magsafe', 'airtag', 'apple watch', 'apple pencil', 'homepod'] },
  { name: 'Samsung', category: 'Consumer Tech', keywords: ['samsung', 'galaxy buds', 'galaxy watch', 'galaxy s2'] },
  { name: 'Anker', category: 'Consumer Tech', keywords: ['anker', 'soundcore', 'eufy', 'anker nano', 'powercore'] },
  { name: 'Dyson', category: 'Home Appliance', keywords: ['dyson', 'dyson airwrap', 'dyson supersonic', 'dyson v15'] },
  { name: 'Nike', category: 'Apparel & Footwear', keywords: ['nike', 'air jordan', 'air force 1', 'air max', 'dunk low', 'swoosh', 'dri-fit'] },
  { name: 'Adidas', category: 'Apparel & Footwear', keywords: ['adidas', 'yeezy', 'ultraboost', 'samba', 'gazelle', 'stan smith'] },
  { name: 'Stanley', category: 'Drinkware', keywords: ['stanley', 'stanley cup', 'stanley quencher', 'quencher h2'] },
  { name: 'YETI', category: 'Drinkware', keywords: ['yeti', 'yeti rambler', 'yeti tumbler'] },
  { name: 'Hydro Flask', category: 'Drinkware', keywords: ['hydro flask', 'hydroflask'] },
  { name: 'Owala', category: 'Drinkware', keywords: ['owala', 'free sip'] },
  { name: 'Ninja', category: 'Kitchen Appliance', keywords: ['ninja', 'nutri ninja', 'ninja foodi', 'ninja creami', 'ninja blender'] },
  { name: 'Lululemon', category: 'Apparel', keywords: ['lululemon', 'align legging', 'scuba hoodie'] },
  { name: 'CeraVe', category: 'Skincare', keywords: ['cerave'] },
  { name: 'Cetaphil', category: 'Skincare', keywords: ['cetaphil'] },
  { name: 'Olaplex', category: 'Haircare', keywords: ['olaplex'] },
  { name: 'The Ordinary', category: 'Skincare', keywords: ['the ordinary', 'deciem'] },
  { name: 'medicube', category: 'K-Beauty', keywords: ['medicube', 'pdrn pink', 'age-r booster'] },
  { name: 'COSRX', category: 'K-Beauty', keywords: ['cosrx', 'advanced snail 96', 'snail mucin'] },
  { name: 'Laneige', category: 'K-Beauty', keywords: ['laneige', 'water sleeping mask', 'lip sleeping mask'] },
  { name: 'Anua', category: 'K-Beauty', keywords: ['anua', 'heartleaf'] },
  { name: 'Beauty of Joseon', category: 'K-Beauty', keywords: ['beauty of joseon', 'joseon'] },
  { name: 'SKIN1004', category: 'K-Beauty', keywords: ['skin1004', 'madagascar centella'] },
  { name: 'Round Lab', category: 'K-Beauty', keywords: ['round lab', 'roundlab', 'dokdo toner'] },
  { name: 'Torriden', category: 'K-Beauty', keywords: ['torriden'] },
  { name: 'Dr. Jart+', category: 'K-Beauty', keywords: ['dr. jart', 'dr jart', 'cicapair'] },
  { name: 'Innisfree', category: 'K-Beauty', keywords: ['innisfree'] },
  { name: 'Sulwhasoo', category: 'K-Beauty', keywords: ['sulwhasoo'] },
  { name: 'Glow Recipe', category: 'Skincare', keywords: ['glow recipe', 'watermelon glow'] },
  { name: 'Paula\'s Choice', category: 'Skincare', keywords: ['paula\'s choice', 'paulas choice'] },
  { name: 'La Roche-Posay', category: 'Skincare', keywords: ['la roche-posay', 'la roche posay', 'la roche'] },
  { name: 'Trevi / Generic Tumbler Trademarks', category: 'Drinkware', keywords: ['simple modern', 'brumate'] },
];

const escapeRe = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Naming layer: find the first registered trademark mentioned in the product identity.
 * Matches the title + brand field first (identity) and only then the description.
 */
function detectRegisteredBrand(title, brandField, description) {
  const identityText = `${title} ${brandField}`.trim();
  const fullText = `${identityText} ${description}`.trim();

  for (const pass of [identityText, fullText]) {
    if (!pass) continue;
    for (const entry of REGISTERED_BRANDS) {
      for (const kw of entry.keywords) {
        if (new RegExp(`\\b${escapeRe(kw)}\\b`, 'i').test(pass)) {
          return { detected: true, name: entry.name, category: entry.category, matchedKeyword: kw };
        }
      }
    }
  }
  return { detected: false, name: null, category: null, matchedKeyword: null };
}

const REPLICA_RED_FLAGS = [
  { pattern: /\b1:1\b|\b1\s*to\s*1\b/i, label: '"1:1" replica terminology detected', weight: 45 },
  { pattern: /\breplica\b|\bsuper\s*clone\b|\bclone\b|\bknockoff\b|\bfake\b/i, label: 'Explicit replica/clone terminology detected', weight: 50 },
  { pattern: /\baaa\+?\s*(grade|quality)\b|\bmirror\s*quality\b|\bua\s*pair\b/i, label: 'Counterfeit grade phrasing ("AAA / Mirror Quality / UA")', weight: 45 },
  { pattern: /\bfactory\s*(surplus|reject|backdoor|direct\s*original)\b/i, label: 'Gray-market / counterfeit claim ("factory surplus/backdoor")', weight: 30 },
  { pattern: /\bno\s*box\b|\bwithout\s*logo\b|\boem\s*original\b|\bunbranded\s*(apple|nike|airpods|jordan)\b/i, label: 'Suspicious unboxed/OEM branded claim', weight: 30 },
];

const COMPATIBLE_SAFE_PATTERN = /\b(compatible\s+with|magsafe[-\s]?compatible|for\s+apple|for\s+iphone|for\s+airpods|fits\s+stanley|replacement\s+band\s+for|case\s+for)\b/i;

export function analyzeAuthenticityRisk(product = {}) {
  const title = String(product.title || '');
  const brandField = String(product.brand || '');
  const description = String(product.description || '');
  const url = String(product.url || '');
  const supplierName = String(product.supplierName || '');
  const combinedText = `${title} ${brandField} ${description} ${url}`.trim();

  const sellingPrice =
    product.sellingPrice && typeof product.sellingPrice === 'object'
      ? product.sellingPrice.value
      : typeof product.sellingPrice === 'number'
      ? product.sellingPrice
      : null;

  const supplierCost =
    product.supplierCost && typeof product.supplierCost === 'object'
      ? product.supplierCost.value
      : typeof product.supplierCost === 'number'
      ? product.supplierCost
      : null;

  let riskScore = 5; // Baseline commercial diligence score
  const signals = [];
  const matchedBrands = [];
  const checklist = [];

  const isCompatibleAccessory =
    COMPATIBLE_SAFE_PATTERN.test(`${title} ${description}`) &&
    !PROTECTED_BRANDS.some((b) => b.brand.toLowerCase() === brandField.trim().toLowerCase());

  // 0. Registered trademark naming layer — used for the amber "IP Protected" warning
  const registeredBrand = detectRegisteredBrand(title, brandField, description);
  const isRegisteredBrand = registeredBrand.detected && !isCompatibleAccessory;

  // 1. Scan Protected Brands
  for (const entry of PROTECTED_BRANDS) {
    const matchedKw = entry.keywords.find((kw) => {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`\\b${escaped}\\b`, 'i').test(combinedText);
    });

    if (matchedKw) {
      // Skip secondary brand hit when another brand merely mentions "MagSafe-compatible" in description
      const isSecondaryCompatibleRef =
        entry.brand === 'Apple' &&
        brandField.trim() !== '' &&
        !/apple/i.test(brandField) &&
        COMPATIBLE_SAFE_PATTERN.test(`${title} ${description}`) &&
        !/airpods|iphone|ipad|macbook|apple watch/i.test(title);

      if (isSecondaryCompatibleRef) {
        continue;
      }
      matchedBrands.push({
        brand: entry.brand,
        matchedKeyword: matchedKw,
        tier: entry.tier,
        amazonGated: entry.amazonGated,
        requiresLOA: entry.requiresLOA,
        enforcementNotes: entry.enforcementNotes,
        shopifyRisk: entry.shopifyRisk,
      });

      if (isCompatibleAccessory) {
        riskScore += 18;
        signals.push({
          severity: 'MODERATE',
          code: 'COMPATIBLE_ACCESSORY_TRADEMARK',
          message: `Accessory references "${matchedKw}" (${entry.brand}). Ensure title strictly uses "Compatible with ${entry.brand}..." and NEVER uses brand logos, trademarks, or patented designs.`,
        });
      } else {
        const basePoints = entry.tier === 'CRITICAL' ? 52 : 42;
        riskScore += basePoints;
        signals.push({
          severity: entry.tier === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
          code: 'RESTRICTED_BRAND_DETECTED',
          message: `Major protected brand detected: ${entry.brand} (matched "${matchedKw}"). Amazon brand-gated; requires Letter of Authorization (LOA) and authorized distributor invoices.`,
        });

        // 2. Price Anomaly Check against Known Authentic MSRP / Wholesale Floors
        for (const floor of entry.productFloors) {
          if (floor.match.test(combinedText)) {
            if (supplierCost !== null && supplierCost < floor.minAuthenticWholesale) {
              const pctBelow = Math.round((1 - supplierCost / floor.minAuthenticWholesale) * 100);
              riskScore += 38;
              signals.push({
                severity: 'CRITICAL',
                code: 'SUPPLIER_PRICE_COUNTERFEIT_ANOMALY',
                message: `Severe counterfeit indicator: Supplier cost $${supplierCost.toFixed(2)} is ${pctBelow}% below the authentic wholesale floor (~$${floor.minAuthenticWholesale}+) for ${floor.label}. Genuine units are not wholesaled at this price.`,
              });
            }
            if (sellingPrice !== null && sellingPrice < floor.minAuthenticRetail * 0.72) {
              const pctBelow = Math.round((1 - sellingPrice / floor.minAuthenticRetail) * 100);
              riskScore += 28;
              signals.push({
                severity: 'CRITICAL',
                code: 'RETAIL_PRICE_ANOMALY',
                message: `Retail price $${sellingPrice.toFixed(2)} is ${pctBelow}% below typical authentic retail floor (~$${floor.minAuthenticRetail}) for ${floor.label}. High likelihood of counterfeit listing or grey-market risk.`,
              });
            }
            break;
          }
        }
      }
    }
  }

  // 3. Replica / Counterfeit Keyword Detection
  for (const flag of REPLICA_RED_FLAGS) {
    if (flag.pattern.test(combinedText) || flag.pattern.test(supplierName)) {
      riskScore += flag.weight;
      signals.push({
        severity: 'CRITICAL',
        code: 'COUNTERFEIT_KEYWORD',
        message: flag.label,
      });
    }
  }

  // 4. Unverified Chinese B2B Marketplace Sourcing + Major Brand Combination
  const isOpenB2BSource = /alibaba|1688|dhgate|aliexpress|temu|wish|cj\s*dropshipping/i.test(
    `${supplierName} ${url} ${description}`
  );
  if (isOpenB2BSource && matchedBrands.length > 0 && !isCompatibleAccessory) {
    riskScore += 25;
    signals.push({
      severity: 'CRITICAL',
      code: 'UNVERIFIED_B2B_BRANDED_SOURCE',
      message: `Branded product (${matchedBrands[0].brand}) paired with open B2B/dropship sourcing (${supplierName || 'AliExpress/Alibaba/DHgate'}). Major brands do NOT authorize wholesale on open B2B portals — extreme counterfeit risk.`,
    });
  }

  // 4b. Registered trademark forcing a HIGH floor (never scored "Low IP risk")
  if (isRegisteredBrand) {
    riskScore = Math.max(riskScore, 60);
    if (!signals.some((sig) => sig.code === 'REGISTERED_BRAND_IP_PROTECTED')) {
      signals.unshift({
        severity: 'HIGH',
        code: 'REGISTERED_BRAND_IP_PROTECTED',
        message: `Registered trademark detected: ${registeredBrand.name} (matched "${registeredBrand.matchedKeyword}"). Reselling this exact branded product needs authorised wholesale plus a Letter of Authorization — Source Generic / Private Label OEM instead.`,
      });
    }
  }

  // 5. Missing brand metadata notice
  if (!brandField.trim() && matchedBrands.length === 0) {
    signals.push({
      severity: 'INFO',
      code: 'UNBRANDED_OR_PRIVATE_LABEL',
      message: 'No restricted major brand detected. Suitable for Private Label or generic sourcing — still run a USPTO trademark & design-patent check before ordering bulk inventory.',
    });
  }

  // Clamp score 0 - 100
  riskScore = Math.min(100, Math.max(0, Math.round(riskScore)));

  let level = 'LOW';
  if (riskScore >= 75) level = 'CRITICAL';
  else if (riskScore >= 45) level = 'HIGH';
  else if (riskScore >= 20) level = 'MODERATE';
  if (isRegisteredBrand && (level === 'LOW' || level === 'MODERATE')) level = 'HIGH';

  // Actionable Compliance Checklist
  if (level === 'CRITICAL' || level === 'HIGH') {
    checklist.push('Do NOT source branded Apple/Nike/major-brand inventory from Alibaba, 1688, DHgate, or AliExpress.');
    checklist.push('Verify authorized distributor status directly with the brand owner and obtain a written Letter of Authorization (LOA).');
    checklist.push('Check Amazon Seller Central -> "Add a Product" to confirm brand/category gating BEFORE purchasing inventory.');
    if (matchedBrands.some((b) => b.brand === 'Apple')) {
      checklist.push('For Apple accessories (cables, chargers, MagSafe), verify official Apple MFi licensee certification.');
    }
    checklist.push('On Shopify, unauthorized branded items risk instant Shopify Payments hold, funds freeze (120+ days), and DMCA/trademark shutdown.');
  } else if (level === 'MODERATE') {
    checklist.push('Verify listing copy strictly uses nominative fair use ("Compatible with...") and removes all third-party logos from product & packaging.');
    checklist.push('Run USPTO trademark & Google Patents search on the exact product shape/mechanism.');
    checklist.push('Request physical pre-shipment sample and verify supplier business license.');
  } else {
    checklist.push('Run a quick USPTO trademark search for your chosen private-label brand name.');
    checklist.push('Verify no utility or design patents cover the product mechanism on Google Patents.');
    checklist.push('Order a physical sample from the supplier to verify build quality, weight, and packaging.');
  }

  const amazonGatingStatus =
    (matchedBrands.length > 0 || isRegisteredBrand) && !isCompatibleAccessory
      ? 'LIKELY GATED / IP RESTRICTED'
      : isCompatibleAccessory
      ? 'TRADEMARK CAUTION (ACCESSORY)'
      : 'LIKELY UNGATED (VERIFY IN SELLER CENTRAL)';

  const shopifyPolicyStatus =
    level === 'CRITICAL'
      ? 'HIGH AUP / PAYMENT FREEZE RISK'
      : level === 'HIGH'
      ? 'MODERATE-HIGH IP TAKEDOWN RISK'
      : 'SAFE FOR PRIVATE LABEL / DTC';

  return {
    riskScore,
    level, // LOW | MODERATE | HIGH | CRITICAL
    registeredBrand: {
      detected: registeredBrand.detected,
      name: registeredBrand.name,
      category: registeredBrand.category,
      matchedKeyword: registeredBrand.matchedKeyword,
      ipProtected: isRegisteredBrand,
    },
    isCounterfeitLikely: level === 'CRITICAL',
    isCompatibleAccessory,
    matchedBrands,
    signals,
    amazonGatingStatus,
    shopifyPolicyStatus,
    checklist,
  };
}
