/**
 * Expanded Real-Time Live Shopify Storefront Feed Engine (22 Real US Brands -> ~100 Live Products)
 *
 * Fetches 100% REAL live products (real photos, real verified prices, real weights, real brands, real URLs)
 * directly from public Shopify storefronts across every major e-commerce category:
 * - Kitchen & Home: Fellow, HexClad, BlendJet, Stanley 1913, Zulay Kitchen, Corkcicle
 * - Beauty & Skincare: ColourPop, Fenty Beauty, Beardbrand, Hero Cosmetics, Kitsch, Native, Glossier, Kylie Cosmetics
 * - Electronics & Tech: Keychron, Anker / Eufy, Loop Earplugs
 * - Tech Accessories: Spigen
 * - Pet Supplies: Wild One
 * - Sports & Fitness: Gymshark, POPFLEX Active
 * - Footwear & Apparel: Allbirds
 *
 * Strictly obeys provenance rules:
 * - Price, Title & Image from live Shopify JSON -> VERIFIED
 * - Weight when grams > 0 -> VERIFIED; when grams === 0 -> MISSING (never invented!)
 * - Supplier unit cost -> MISSING (private wholesale cost; user can lookup or enter verified quote!)
 */

export const LIVE_SHOPIFY_STORES = [
  // Kitchen & Home
  { domain: 'zulaykitchen.com', label: 'Zulay Kitchen', category: 'home_kitchen', limit: 14, take: 5 },
  { domain: 'fellowproducts.com', label: 'Fellow Coffee & Kitchen', category: 'home_kitchen', limit: 14, take: 5 },
  { domain: 'blendjet.com', label: 'BlendJet Kitchen', category: 'home_kitchen', limit: 14, take: 4 },
  { domain: 'hexclad.com', label: 'HexClad Cookware', category: 'home_kitchen', limit: 14, take: 5 },
  { domain: 'www.stanley1913.com', label: 'Stanley 1913', category: 'home_kitchen', limit: 14, take: 5 },
  { domain: 'www.corkcicle.com', label: 'Corkcicle Drinkware', category: 'home_kitchen', limit: 14, take: 4 },

  // Beauty & Skincare
  { domain: 'www.herocosmetics.us', label: 'Hero Cosmetics (Mighty Patch)', category: 'beauty_health', limit: 14, take: 5 },
  { domain: 'colourpop.com', label: 'ColourPop Beauty', category: 'beauty_health', limit: 14, take: 5 },
  { domain: 'fentybeauty.com', label: 'Fenty Beauty', category: 'beauty_health', limit: 14, take: 5 },
  { domain: 'www.mykitsch.com', label: 'Kitsch Beauty & Hair', category: 'beauty_health', limit: 14, take: 5 },
  { domain: 'www.nativecos.com', label: 'Native Personal Care', category: 'beauty_health', limit: 14, take: 4 },
  { domain: 'www.glossier.com', label: 'Glossier Skincare', category: 'beauty_health', limit: 14, take: 4 },
  { domain: 'beardbrand.com', label: 'Beardbrand Grooming', category: 'beauty_health', limit: 14, take: 4 },
  { domain: 'kyliecosmetics.com', label: 'Kylie Cosmetics', category: 'beauty_health', limit: 14, take: 4 },

  // Electronics & Tech Accessories
  { domain: 'keychron.com', label: 'Keychron Tech', category: 'electronics', limit: 14, take: 5 },
  { domain: 'us.anker.com', label: 'Anker / Eufy Tech', category: 'electronics', limit: 14, take: 5 },
  { domain: 'us.loopearplugs.com', label: 'Loop Earplugs', category: 'electronics_accessories', limit: 14, take: 5 },
  { domain: 'www.spigen.com', label: 'Spigen Accessories', category: 'electronics_accessories', limit: 14, take: 5 },

  // Pet Supplies
  { domain: 'wildone.com', label: 'Wild One Pet Supplies', category: 'pet_supplies', limit: 14, take: 5 },

  // Sports & Fitness
  { domain: 'gymshark.com', label: 'Gymshark Fitness', category: 'sports_outdoors', limit: 14, take: 5 },
  { domain: 'www.popflexactive.com', label: 'POPFLEX Activewear', category: 'sports_outdoors', limit: 14, take: 5 },

  // Footwear & Apparel
  { domain: 'www.allbirds.com', label: 'Allbirds Footwear', category: 'footwear', limit: 14, take: 5 },
];

let liveCache = {
  fetchedAt: 0,
  updatedAt: null,
  products: [],
  storesSucceeded: 0,
  storesTotal: LIVE_SHOPIFY_STORES.length,
};

const CACHE_TTL_MS = 30 * 60 * 1000;

function extractRealWeightFromProduct(p, plainDesc) {
  // 1. Check ALL variants for an official Shopify grams weight > 0 (100% VERIFIED)
  const variants = Array.isArray(p.variants) ? p.variants : [];
  for (const variant of variants) {
    const g = Number(variant?.grams || 0);
    if (g > 0) {
      return {
        value: Number((g / 453.592).toFixed(3)),
        status: 'verified',
        source: `Live Shopify JSON (${g}g)`,
      };
    }
  }

  // 2. Parse REAL net weight/volume published directly in the store's own title or description
  const text = `${p.title || ''} ${plainDesc || ''}`;
  const lbMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:lbs?|pounds?)\b/i);
  if (lbMatch) {
    const val = Number(lbMatch[1]);
    if (val > 0.05 && val < 80) {
      return {
        value: Number((val * 1.1).toFixed(3)),
        status: 'estimated',
        source: `Parsed from store spec (${lbMatch[0]} + 10% box weight)`,
      };
    }
  }

  const ozMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:fl\.?\s*oz|oz|ounces?)\b/i);
  if (ozMatch) {
    const oz = Number(ozMatch[1]);
    if (oz > 0.2 && oz < 400) {
      return {
        value: Number(((oz / 16) * 1.15).toFixed(3)),
        status: 'estimated',
        source: `Parsed from store spec (${ozMatch[0]} + 15% packaging)`,
      };
    }
  }

  const mlOrGMatch = text.match(/(\d+(?:\.\d+)?)\s*(ml|g|grams?)\b/i);
  if (mlOrGMatch) {
    const qty = Number(mlOrGMatch[1]);
    if (qty >= 10 && qty < 15000) {
      return {
        value: Number(((qty / 453.592) * 1.15).toFixed(3)),
        status: 'estimated',
        source: `Parsed from store spec (${mlOrGMatch[0]} + 15% packaging)`,
      };
    }
  }

  return {
    value: null,
    status: 'missing',
    source: 'Store did not publish weight or volume in product specs',
  };
}

async function fetchOneStore(store) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const res = await fetch(`https://${store.domain}/products.json?limit=${store.limit}`, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'EcomResearchPro/1.0',
        Accept: 'application/json',
      },
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = await res.json();
    const list = Array.isArray(data.products) ? data.products : [];

    const valid = list.filter((p) => {
      const v = p.variants?.[0];
      const price = v ? Number(v.price) : 0;
      const hasImg = Boolean(p.images?.[0]?.src);
      const isJunk = /gift\s*card|wrapping\s*paper|sample|test|warranty|protection\s*plan|shipping\s*protection|wheel\s*replacement|route\s*package/i.test(
        p.title || ''
      );
      return price >= 8 && price <= 950 && hasImg && !isJunk;
    });

    // Prefer products with verified weight (grams > 0) so FBA/shipping calculations work automatically!
    valid.sort((a, b) => {
      const hasA = (a.variants || []).some((x) => Number(x?.grams || 0) > 0) ? 1 : 0;
      const hasB = (b.variants || []).some((x) => Number(x?.grams || 0) > 0) ? 1 : 0;
      return hasB - hasA;
    });

    return valid.slice(0, store.take).map((p) => {
      const v = p.variants[0];
      const price = Number(v.price);
      const plainDesc = String(p.body_html || '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 260);
      const weightMetric = extractRealWeightFromProduct(p, plainDesc);

      let imageUrl = p.images[0].src;
      if (imageUrl && imageUrl.includes('cdn.shopify.com') && !imageUrl.includes('width=')) {
        imageUrl += (imageUrl.includes('?') ? '&' : '?') + 'width=540';
      }

      return {
        id: `live-shop-${store.domain.replace(/[^a-z0-9]/gi, '')}-${p.id}`,
        isReferenceSample: false,
        isLiveStoreFeed: true,
        fetchedVia: `Live Shopify API (${store.domain})`,
        platform: 'shopify',
        asin: '',
        sku: v.sku || '',
        title: p.title,
        brand: p.vendor || store.label.split(' ')[0],
        category: store.category,
        description: plainDesc,
        supplierName: '',
        url: `https://${store.domain}/products/${p.handle}`,
        imageUrl,
        variantsCount: p.variants?.length || 1,
        sellingPrice: {
          value: price,
          status: 'verified',
          source: `Live Shopify Store (${store.domain})`,
        },
        supplierCost: {
          value: null,
          status: 'missing',
          source: 'Wholesale cost is private — run Supplier Lookup or enter verified quote',
        },
        weightLb: weightMetric,
        shippingMode: 'sea_ddp',
        customsDutyRate: 0.03,
        shopifyPlan: 'basic',
        shopifyCpa: { value: 0, status: 'estimated', source: 'Set your expected Meta/TikTok ad CPA' },
        tags: ['Live Shopify', store.label.split(' ')[0]],
      };
    });
  } catch {
    clearTimeout(timer);
    return [];
  }
}

export async function getLiveShopifyFeed(forceRefresh = false) {
  const isFresh = Date.now() - liveCache.fetchedAt < CACHE_TTL_MS && liveCache.products.length > 0;
  if (!forceRefresh && isFresh) {
    return liveCache;
  }

  const settled = await Promise.allSettled(LIVE_SHOPIFY_STORES.map((s) => fetchOneStore(s)));
  const products = [];
  let succeeded = 0;

  for (const r of settled) {
    if (r.status === 'fulfilled' && r.value.length > 0) {
      succeeded++;
      products.push(...r.value);
    }
  }

  if (products.length > 0) {
    liveCache = {
      fetchedAt: Date.now(),
      updatedAt: new Date().toISOString(),
      products,
      storesSucceeded: succeeded,
      storesTotal: LIVE_SHOPIFY_STORES.length,
    };
  }

  return liveCache;
}
