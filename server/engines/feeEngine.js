/**
 * Deterministic Financial, Shipping, FBA Fee, Referral Fee, Profit, ROI & Break-Even Engine
 *
 * STRICT PROVENANCE RULES:
 * - 'verified'  : Direct from official fee schedule, live verified store/API data, or user-entered verified quote.
 * - 'estimated' : Transparently calculated using published freight/storage benchmarks or user assumptions.
 * - 'missing'   : Source did not provide this data and user has not entered it. NEVER invented or faked.
 */

export const AMAZON_CATEGORIES = {
  home_kitchen: {
    label: 'Home & Kitchen',
    referralFn: (price) => Math.max(0.3, price * 0.15),
    referralRateDisplay: '15% (min $0.30)',
    effectiveRate: () => 0.15,
  },
  electronics: {
    label: 'Consumer Electronics',
    referralFn: (price) => Math.max(0.3, price * 0.08),
    referralRateDisplay: '8% (min $0.30)',
    effectiveRate: () => 0.08,
  },
  electronics_accessories: {
    label: 'Electronics Accessories',
    referralFn: (price) => {
      const fee = price <= 100 ? price * 0.15 : 100 * 0.15 + (price - 100) * 0.08;
      return Math.max(0.3, fee);
    },
    referralRateDisplay: '15% up to $100, 8% above (min $0.30)',
    effectiveRate: (price) => (price && price > 100 ? 0.08 : 0.15),
  },
  beauty_health: {
    label: 'Beauty & Personal Care',
    referralFn: (price) => Math.max(0.3, price * (price <= 10 ? 0.08 : 0.15)),
    referralRateDisplay: '8% (≤$10) / 15% (>$10)',
    effectiveRate: (price) => (price && price <= 10 ? 0.08 : 0.15),
  },
  apparel: {
    label: 'Clothing & Apparel',
    referralFn: (price) => {
      const rate = price <= 15 ? 0.05 : price <= 20 ? 0.10 : 0.17;
      return Math.max(0.3, price * rate);
    },
    referralRateDisplay: '5% (≤$15) / 10% ($15-$20) / 17% (>$20)',
    effectiveRate: (price) => (!price ? 0.17 : price <= 15 ? 0.05 : price <= 20 ? 0.10 : 0.17),
  },
  footwear: {
    label: 'Shoes & Footwear',
    referralFn: (price) => Math.max(0.3, price * 0.15),
    referralRateDisplay: '15% (min $0.30)',
    effectiveRate: () => 0.15,
  },
  toys_games: {
    label: 'Toys & Games',
    referralFn: (price) => Math.max(0.3, price * 0.15),
    referralRateDisplay: '15% (min $0.30)',
    effectiveRate: () => 0.15,
  },
  sports_outdoors: {
    label: 'Sports & Outdoors',
    referralFn: (price) => Math.max(0.3, price * 0.15),
    referralRateDisplay: '15% (min $0.30)',
    effectiveRate: () => 0.15,
  },
  pet_supplies: {
    label: 'Pet Supplies',
    referralFn: (price) => Math.max(0.3, price * 0.15),
    referralRateDisplay: '15% (min $0.30)',
    effectiveRate: () => 0.15,
  },
  office_products: {
    label: 'Office Products',
    referralFn: (price) => Math.max(0.3, price * 0.15),
    referralRateDisplay: '15% (min $0.30)',
    effectiveRate: () => 0.15,
  },
  automotive: {
    label: 'Automotive & Powersports',
    referralFn: (price) => Math.max(0.3, price * 0.12),
    referralRateDisplay: '12% (min $0.30)',
    effectiveRate: () => 0.12,
  },
  watches: {
    label: 'Watches',
    referralFn: (price) => {
      const fee = price <= 1500 ? price * 0.16 : 1500 * 0.16 + (price - 1500) * 0.03;
      return Math.max(0.3, fee);
    },
    referralRateDisplay: '16% up to $1,500, 3% above',
    effectiveRate: () => 0.16,
  },
  general: {
    label: 'General / Other',
    referralFn: (price) => Math.max(0.3, price * 0.15),
    referralRateDisplay: '15% (min $0.30)',
    effectiveRate: () => 0.15,
  },
};

export const SHOPIFY_PLANS = {
  basic: { label: 'Shopify Basic', rate: 0.029, fixed: 0.30, thirdPartyExtra: 0.02 },
  shopify: { label: 'Shopify Grow', rate: 0.026, fixed: 0.30, thirdPartyExtra: 0.01 },
  advanced: { label: 'Shopify Advanced', rate: 0.024, fixed: 0.30, thirdPartyExtra: 0.006 },
  plus: { label: 'Shopify Plus', rate: 0.0225, fixed: 0.30, thirdPartyExtra: 0.002 },
};

export const SHIPPING_MODES = {
  sea_ddp: { label: 'Sea Freight DDP (China → US)', perKgUsd: 2.60, minPerUnit: 0.45, transitDays: '28–40 days' },
  air_ddp: { label: 'Air DDP (China → US)', perKgUsd: 7.20, minPerUnit: 1.25, transitDays: '9–14 days' },
  air_express: { label: 'DHL / FedEx Express Air', perKgUsd: 10.50, minPerUnit: 2.20, transitDays: '4–7 days' },
  domestic_us: { label: 'US Domestic Ground Inbound', perKgUsd: 1.85, minPerUnit: 0.65, transitDays: '3–6 days' },
};

export function round2(n) {
  if (n === null || n === undefined || Number.isNaN(n) || !Number.isFinite(n)) return null;
  return Math.round(n * 100) / 100;
}

/**
 * Combine provenance statuses: weakest link wins.
 * missing > estimated > verified
 */
export function combineStatus(...statuses) {
  const valid = statuses.filter(Boolean);
  if (valid.length === 0) return 'missing';
  if (valid.includes('missing')) return 'missing';
  if (valid.includes('estimated')) return 'estimated';
  return 'verified';
}

export function normalizeField(field, defaultSource = 'Not provided') {
  if (field === null || field === undefined) {
    return { value: null, status: 'missing', source: defaultSource };
  }
  if (typeof field === 'number') {
    if (Number.isNaN(field) || !Number.isFinite(field)) {
      return { value: null, status: 'missing', source: defaultSource };
    }
    return { value: field, status: 'verified', source: defaultSource };
  }
  if (typeof field === 'object') {
    const val =
      field.value === null || field.value === '' || field.value === undefined
        ? null
        : Number(field.value);
    if (val === null || Number.isNaN(val) || !Number.isFinite(val)) {
      return { value: null, status: 'missing', source: field.source || defaultSource };
    }
    return {
      value: val,
      status: field.status || 'estimated',
      source: field.source || defaultSource,
    };
  }
  const parsed = Number(field);
  if (Number.isNaN(parsed)) {
    return { value: null, status: 'missing', source: defaultSource };
  }
  return { value: parsed, status: 'estimated', source: defaultSource };
}

/**
 * Official Amazon US FBA Fulfillment Size Tier & Fee Table (2025/2026 schedule)
 * weightLb: actual weight in pounds
 * dimensionsIn: { length, width, height } in inches (optional)
 * sellingPrice: used for Low-Price FBA (<$10 gets -$0.77 discount)
 */
export function calculateAmazonFbaFulfillment(weightField, dimensionsIn, sellingPrice) {
  if (weightField.status === 'missing' || weightField.value === null || weightField.value <= 0) {
    return {
      value: null,
      status: 'missing',
      source: 'Weight required to compute Amazon FBA fulfillment fee',
      sizeTier: 'Add weight for exact size tier',
      billableWeightLb: null,
      cubicFeet: null,
    };
  }

  const actualLb = weightField.value;
  let dims = null;
  let dimWeightLb = null;
  let cubicFeet = null;

  if (
    dimensionsIn &&
    Number(dimensionsIn.length) > 0 &&
    Number(dimensionsIn.width) > 0 &&
    Number(dimensionsIn.height) > 0
  ) {
    const sorted = [
      Number(dimensionsIn.length),
      Number(dimensionsIn.width),
      Number(dimensionsIn.height),
    ].sort((a, b) => b - a);
    dims = { longest: sorted[0], median: sorted[1], shortest: sorted[2] };
    dimWeightLb = (dims.longest * dims.median * dims.shortest) / 139;
    cubicFeet = (dims.longest * dims.median * dims.shortest) / 1728;
  }

  // Determine size tier
  let sizeTier = 'Large Standard';
  if (dims) {
    const girth = 2 * (dims.median + dims.shortest);
    const lengthPlusGirth = dims.longest + girth;
    if (
      actualLb <= 1 &&
      dims.longest <= 15 &&
      dims.median <= 12 &&
      dims.shortest <= 0.75
    ) {
      sizeTier = 'Small Standard';
    } else if (
      actualLb <= 20 &&
      dims.longest <= 18 &&
      dims.median <= 14 &&
      dims.shortest <= 8
    ) {
      sizeTier = 'Large Standard';
    } else if (
      actualLb <= 50 &&
      dims.longest <= 59 &&
      dims.median <= 33 &&
      dims.shortest <= 33 &&
      lengthPlusGirth <= 130
    ) {
      sizeTier = 'Large Bulky';
    } else {
      sizeTier = 'Extra-Large';
    }
  } else {
    // Without dimensions, infer conservatively by weight and mark as estimated
    if (actualLb <= 0.5) sizeTier = 'Small Standard (est.)';
    else if (actualLb <= 20) sizeTier = 'Large Standard (est.)';
    else if (actualLb <= 50) sizeTier = 'Large Bulky (est.)';
    else sizeTier = 'Extra-Large (est.)';
  }

  const billableWeightLb =
    sizeTier.startsWith('Small Standard') || !dimWeightLb
      ? actualLb
      : Math.max(actualLb, dimWeightLb);

  const oz = billableWeightLb * 16;
  let baseFee = 0;

  if (sizeTier.startsWith('Small Standard')) {
    if (oz <= 2) baseFee = 3.06;
    else if (oz <= 4) baseFee = 3.15;
    else if (oz <= 6) baseFee = 3.24;
    else if (oz <= 8) baseFee = 3.33;
    else if (oz <= 10) baseFee = 3.43;
    else if (oz <= 12) baseFee = 3.53;
    else if (oz <= 14) baseFee = 3.60;
    else baseFee = 3.65;
  } else if (sizeTier.startsWith('Large Standard')) {
    if (oz <= 4) baseFee = 3.68;
    else if (oz <= 8) baseFee = 3.90;
    else if (oz <= 12) baseFee = 4.15;
    else if (oz <= 16) baseFee = 4.55;
    else if (billableWeightLb <= 1.25) baseFee = 4.99;
    else if (billableWeightLb <= 1.5) baseFee = 5.37;
    else if (billableWeightLb <= 1.75) baseFee = 5.52;
    else if (billableWeightLb <= 2.0) baseFee = 5.77;
    else if (billableWeightLb <= 2.25) baseFee = 5.87;
    else if (billableWeightLb <= 2.5) baseFee = 6.05;
    else if (billableWeightLb <= 2.75) baseFee = 6.21;
    else if (billableWeightLb <= 3.0) baseFee = 6.62;
    else {
      const extraHalfLbs = Math.ceil((billableWeightLb - 3.0) / 0.25);
      baseFee = 6.92 + extraHalfLbs * 0.08;
    }
  } else if (sizeTier.startsWith('Large Bulky')) {
    const extraLbs = Math.max(0, Math.ceil(billableWeightLb - 1));
    baseFee = 9.61 + extraLbs * 0.38;
  } else {
    const extraLbs = Math.max(0, Math.ceil(billableWeightLb - 1));
    baseFee = 26.33 + extraLbs * 0.38;
  }

  // Low-Price FBA rates (< $10 saves $0.77/unit)
  const lowPriceDiscount = sellingPrice !== null && sellingPrice < 10 ? 0.77 : 0;
  const finalFee = Math.max(1.99, round2(baseFee - lowPriceDiscount));

  const feeStatus = dims
    ? combineStatus(weightField.status, 'verified')
    : 'estimated';

  return {
    value: finalFee,
    status: feeStatus,
    source: dims
      ? `Amazon US FBA Schedule (${sizeTier}, ${round2(billableWeightLb)} lb billable)`
      : `Amazon US FBA Schedule (${sizeTier} — dimensions missing, using weight only)`,
    sizeTier,
    billableWeightLb: round2(billableWeightLb),
    cubicFeet: cubicFeet ? Math.round(cubicFeet * 1000) / 1000 : null,
    lowPriceDiscountApplied: lowPriceDiscount > 0,
  };
}

/**
 * Monthly FBA Storage Fee: $0.78/cu ft (Jan-Sep), $2.40/cu ft (Oct-Dec Q4)
 */
export function calculateFbaStorage(cubicFeet, weightField, isQ4Peak = false) {
  const ratePerCuFt = isQ4Peak ? 2.40 : 0.78;
  if (cubicFeet && cubicFeet > 0) {
    return {
      value: round2(Math.max(0.01, cubicFeet * ratePerCuFt)),
      status: 'verified',
      source: `Amazon FBA Storage (${isQ4Peak ? 'Q4 Peak $2.40' : 'Standard $0.78'}/cu ft × ${cubicFeet} cu ft)`,
    };
  }
  if (weightField.status !== 'missing' && weightField.value > 0) {
    // Transparent rough volume estimate from weight (~0.06 cu ft per lb for consumer goods)
    const estCuFt = Math.max(0.02, weightField.value * 0.06);
    return {
      value: round2(Math.max(0.02, estCuFt * ratePerCuFt)),
      status: 'estimated',
      source: `Estimated FBA storage (dimensions missing; est. ${round2(estCuFt)} cu ft @ $${ratePerCuFt}/cu ft)`,
    };
  }
  return {
    value: null,
    status: 'missing',
    source: 'Dimensions or weight required for storage fee',
  };
}

/**
 * Inbound Shipping Cost (Supplier -> FBA warehouse or 3PL)
 */
export function calculateInboundShipping(shippingOverride, weightField, shippingMode = 'sea_ddp') {
  const override = normalizeField(shippingOverride, 'User verified freight quote');
  if (override.status !== 'missing' && override.value !== null) {
    return override;
  }

  if (weightField.status === 'missing' || weightField.value === null || weightField.value <= 0) {
    return {
      value: null,
      status: 'missing',
      source: 'Weight or freight quote required for shipping calculation',
    };
  }

  const mode = SHIPPING_MODES[shippingMode] || SHIPPING_MODES.sea_ddp;
  const weightKg = weightField.value * 0.453592;
  const cost = Math.max(mode.minPerUnit, weightKg * mode.perKgUsd);
  return {
    value: round2(cost),
    status: 'estimated',
    source: `${mode.label}: ${round2(weightKg)} kg × $${mode.perKgUsd}/kg (min $${mode.minPerUnit})`,
  };
}

/**
 * Shopify Outbound Customer Shipping / 3PL Fulfillment Estimate
 */
export function calculateShopifyOutboundShipping(outboundOverride, weightField) {
  const override = normalizeField(outboundOverride, 'User verified fulfillment shipping');
  if (override.status !== 'missing' && override.value !== null) {
    return override;
  }
  if (weightField.status === 'missing' || weightField.value === null || weightField.value <= 0) {
    return {
      value: null,
      status: 'missing',
      source: 'Weight or shipping rate required for Shopify fulfillment',
    };
  }
  // USPS Ground Advantage / 3PL Pick & Pack standard benchmark
  const lb = weightField.value;
  let rate = 4.65;
  if (lb <= 0.5) rate = 4.65;
  else if (lb <= 1) rate = 5.45;
  else if (lb <= 2) rate = 6.90;
  else if (lb <= 5) rate = 9.40;
  else rate = 9.40 + Math.ceil(lb - 5) * 1.15;

  return {
    value: round2(rate),
    status: 'estimated',
    source: `Est. USPS Ground Advantage / 3PL (${round2(lb)} lb tier)`,
  };
}

/**
 * TikTok Shop & eBay fee models (US, 2026 published rates).
 * - TikTok Shop: 6% referral commission + creator/affiliate commission (product or 10% default)
 *   + 2.9% + $0.30 payment processing.
 * - eBay: 13.25% final value fee on most categories + $0.30 per-order fee (payments included).
 */
export const MARKETPLACE_FEES = {
  tiktok: { referralRate: 0.06, paymentRate: 0.029, paymentFixed: 0.3, defaultCreatorRate: 0.1 },
  ebay: { finalValueRate: 0.1325, paymentRate: 0, paymentFixed: 0.3, defaultCreatorRate: 0 },
};

/**
 * Full Financial Calculation for Amazon FBA, Shopify, TikTok Shop and eBay
 */
export function calculateFinancials(input = {}) {
  const platform =
    input.platform === 'shopify'
      ? 'shopify'
      : input.platform === 'tiktok'
      ? 'tiktok'
      : input.platform === 'ebay'
      ? 'ebay'
      : 'amazon';
  const categoryKey = AMAZON_CATEGORIES[input.category] ? input.category : 'general';
  const category = AMAZON_CATEGORIES[categoryKey];
  const shopifyPlanKey = SHOPIFY_PLANS[input.shopifyPlan] ? input.shopifyPlan : 'basic';
  const shopifyPlan = SHOPIFY_PLANS[shopifyPlanKey];
  const shippingMode = SHIPPING_MODES[input.shippingMode] ? input.shippingMode : 'sea_ddp';
  const isQ4Peak = Boolean(input.isQ4Peak);

  const sellingPrice = normalizeField(input.sellingPrice, 'Selling price not provided');
  const supplierCost = normalizeField(input.supplierCost, 'Supplier unit cost not provided');
  const weightLb = normalizeField(input.weightLb, 'Product weight not provided');
  const customsDutyRate = Number(input.customsDutyRate ?? 0); // e.g., 0.05 = 5%
  const adTacosRate = Number(input.adTacosRate ?? 0); // Amazon PPC TACoS e.g., 0.10 = 10%
  // Returns / damaged-goods / refund buffer (e.g. 0.05 = 5% of the selling price). Real sellers
  // always leak money here, so it belongs in Net Profit instead of being silently ignored.
  const returnBufferPct = Math.min(0.5, Math.max(0, Number(input.returnBufferPct ?? 0)));
  const shopifyCpa = normalizeField(
    input.shopifyCpa !== undefined && input.shopifyCpa !== null
      ? input.shopifyCpa
      : { value: 0, status: 'estimated', source: 'No ad CPA set ($0 default)' },
    'Ad CPA'
  );
  const fixedLaunchCost = Number(input.fixedLaunchCost ?? 0);
  const moq = Number(input.moq ?? 0);
  const useThirdPartyGateway = Boolean(input.useThirdPartyGateway);

  // Inbound Shipping
  const inboundShipping = calculateInboundShipping(
    input.inboundShipping,
    weightLb,
    shippingMode
  );

  // Customs & Duties (on supplier unit cost)
  let customsDuty;
  if (supplierCost.status === 'missing') {
    customsDuty = {
      value: null,
      status: 'missing',
      source: 'Requires supplier cost to calculate customs/duties',
    };
  } else {
    customsDuty = {
      value: round2(supplierCost.value * customsDutyRate),
      status: customsDutyRate === 0 ? 'verified' : combineStatus(supplierCost.status, 'estimated'),
      source:
        customsDutyRate === 0
          ? '0% duty configured'
          : `${round2(customsDutyRate * 100)}% import duty on $${supplierCost.value}`,
    };
  }

  // Landed Unit Cost = Supplier Cost + Inbound Shipping + Customs Duty
  const landedMissingDeps = [];
  if (supplierCost.status === 'missing') landedMissingDeps.push('Supplier Cost');
  if (inboundShipping.status === 'missing') landedMissingDeps.push('Inbound Shipping / Weight');

  const landedUnitCost =
    landedMissingDeps.length > 0
      ? {
          value: null,
          status: 'missing',
          source: `Add real data: ${landedMissingDeps.join(', ')}`,
          missingDependencies: landedMissingDeps,
        }
      : {
          value: round2(supplierCost.value + inboundShipping.value + (customsDuty.value || 0)),
          status: combineStatus(supplierCost.status, inboundShipping.status, customsDuty.status),
          source: 'Supplier Cost + Inbound Shipping + Duties',
        };

  // ==================== AMAZON FBA CALCULATION ====================
  const amazonReferralFee =
    sellingPrice.status === 'missing'
      ? {
          value: null,
          status: 'missing',
          source: `Selling price required (${category.label}: ${category.referralRateDisplay})`,
        }
      : {
          value: round2(category.referralFn(sellingPrice.value)),
          status: combineStatus(sellingPrice.status, 'verified'),
          source: `Amazon ${category.label} Referral Fee: ${category.referralRateDisplay}`,
        };

  const amazonFbaFulfillment = calculateAmazonFbaFulfillment(
    weightLb,
    input.dimensionsIn,
    sellingPrice.value
  );

  const amazonStorageFee = calculateFbaStorage(
    amazonFbaFulfillment.cubicFeet,
    weightLb,
    isQ4Peak
  );

  const amazonAdSpend =
    adTacosRate <= 0
      ? { value: 0, status: 'verified', source: 'PPC / TACoS set to 0%' }
      : sellingPrice.status === 'missing'
      ? { value: null, status: 'missing', source: 'Selling price required for PPC % calculation' }
      : {
          value: round2(sellingPrice.value * adTacosRate),
          status: 'estimated',
          source: `Estimated PPC spend (${round2(adTacosRate * 100)}% TACoS)`,
        };

  const returnBuffer =
    returnBufferPct <= 0
      ? { value: 0, status: 'verified', source: 'Returns / damage buffer set to 0%' }
      : sellingPrice.status === 'missing'
      ? { value: null, status: 'missing', source: 'Selling price required for the returns buffer %' }
      : {
          value: round2(sellingPrice.value * returnBufferPct),
          status: 'estimated',
          source: `Returns / refunds / damage buffer (${round2(returnBufferPct * 100)}% of selling price)`,
        };

  const amazonMissing = [];
  if (sellingPrice.status === 'missing') amazonMissing.push('Selling Price');
  if (landedUnitCost.status === 'missing') amazonMissing.push(...(landedUnitCost.missingDependencies || ['Landed Cost']));
  if (amazonFbaFulfillment.status === 'missing') amazonMissing.push('Weight (FBA Fee)');
  if (amazonStorageFee.status === 'missing') amazonMissing.push('Storage Fee');

  const amazonTotalFees =
    amazonReferralFee.status === 'missing' ||
    amazonFbaFulfillment.status === 'missing' ||
    amazonStorageFee.status === 'missing' ||
    amazonAdSpend.status === 'missing' ||
    returnBuffer.status === 'missing'
      ? {
          value: null,
          status: 'missing',
          source: 'Requires selling price and weight/dimensions',
        }
      : {
          value: round2(
            amazonReferralFee.value +
              amazonFbaFulfillment.value +
              amazonStorageFee.value +
              amazonAdSpend.value +
              (returnBuffer.value || 0)
          ),
          status: combineStatus(
            amazonReferralFee.status,
            amazonFbaFulfillment.status,
            amazonStorageFee.status,
            amazonAdSpend.status,
            returnBuffer.status
          ),
          source: 'Referral + FBA Fulfillment + Monthly Storage + PPC + Returns buffer',
        };

  let amazonNetProfit, amazonMarginPct, amazonRoiPct, amazonBreakEvenPrice, amazonBreakEvenUnits;

  // Break-Even Selling Price (can be computed even if sellingPrice is missing, provided landed + FBA + storage are known!)
  if (
    landedUnitCost.status !== 'missing' &&
    amazonFbaFulfillment.status !== 'missing' &&
    amazonStorageFee.status !== 'missing'
  ) {
    const fixedPerUnit = landedUnitCost.value + amazonFbaFulfillment.value + amazonStorageFee.value;
    const refRate = category.effectiveRate(sellingPrice.value || 25);
    const denom = 1 - refRate - adTacosRate - returnBufferPct;
    const rawBe = denom > 0 ? fixedPerUnit / denom : null;
    // Account for $0.30 minimum referral fee
    const beWithMinFee =
      rawBe !== null && rawBe * refRate < 0.30 ? (fixedPerUnit + 0.30) / (1 - adTacosRate - returnBufferPct) : rawBe;
    amazonBreakEvenPrice = {
      value: round2(beWithMinFee),
      status: combineStatus(landedUnitCost.status, amazonFbaFulfillment.status, amazonStorageFee.status),
      source: 'Exact break-even price covering landed cost, FBA, storage & referral %',
    };
  } else {
    amazonBreakEvenPrice = {
      value: null,
      status: 'missing',
      source: 'Requires landed cost and weight to compute break-even price',
    };
  }

  if (amazonMissing.length === 0 && amazonTotalFees.value !== null && landedUnitCost.value !== null) {
    const net = round2(sellingPrice.value - landedUnitCost.value - amazonTotalFees.value);
    const margin = sellingPrice.value > 0 ? round2((net / sellingPrice.value) * 100) : null;
    const roi = landedUnitCost.value > 0 ? round2((net / landedUnitCost.value) * 100) : null;
    const overallStatus = combineStatus(sellingPrice.status, landedUnitCost.status, amazonTotalFees.status);

    amazonNetProfit = { value: net, status: overallStatus, source: 'Selling Price − Landed Cost − Total Amazon Fees (incl. PPC + returns buffer)' };
    amazonMarginPct = { value: margin, status: overallStatus, source: 'Net Profit ÷ Selling Price × 100' };
    amazonRoiPct = { value: roi, status: overallStatus, source: 'Net Profit ÷ Landed Unit Cost × 100' };

    const investment = fixedLaunchCost + (moq > 0 ? moq * landedUnitCost.value : 0);
    if (investment > 0 && net > 0) {
      amazonBreakEvenUnits = {
        value: Math.ceil(investment / net),
        status: overallStatus,
        source: `Units needed to recover $${round2(investment)} (MOQ + launch budget)`,
      };
    } else if (net <= 0) {
      amazonBreakEvenUnits = {
        value: null,
        status: overallStatus,
        source: 'Unprofitable at current price — cannot break even',
      };
    } else {
      amazonBreakEvenUnits = {
        value: 1,
        status: overallStatus,
        source: 'Profitable from unit 1 (no fixed launch/MOQ capital entered)',
      };
    }
  } else {
    const uniqueMissing = [...new Set(amazonMissing)];
    const msg = `To finish the real numbers, add: ${uniqueMissing.join(', ')}`;
    amazonNetProfit = { value: null, status: 'missing', source: msg, missingDependencies: uniqueMissing };
    amazonMarginPct = { value: null, status: 'missing', source: msg, missingDependencies: uniqueMissing };
    amazonRoiPct = { value: null, status: 'missing', source: msg, missingDependencies: uniqueMissing };
    amazonBreakEvenUnits = { value: null, status: 'missing', source: msg, missingDependencies: uniqueMissing };
  }

  // ==================== SHOPIFY CALCULATION ====================
  const shopifyOutboundShipping = calculateShopifyOutboundShipping(
    input.shopifyOutboundShipping,
    weightLb
  );

  const effectivePaymentRate =
    shopifyPlan.rate + (useThirdPartyGateway ? shopifyPlan.thirdPartyExtra : 0);

  const shopifyPaymentFee =
    sellingPrice.status === 'missing'
      ? {
          value: null,
          status: 'missing',
          source: `Selling price required (${shopifyPlan.label}: ${round2(effectivePaymentRate * 100)}% + $${shopifyPlan.fixed})`,
        }
      : {
          value: round2(sellingPrice.value * effectivePaymentRate + shopifyPlan.fixed),
          status: combineStatus(sellingPrice.status, 'verified'),
          source: `${shopifyPlan.label} (${round2(effectivePaymentRate * 100)}% + $${shopifyPlan.fixed.toFixed(2)})`,
        };

  const shopifyMissing = [];
  if (sellingPrice.status === 'missing') shopifyMissing.push('Selling Price');
  if (landedUnitCost.status === 'missing') shopifyMissing.push(...(landedUnitCost.missingDependencies || ['Landed Cost']));
  if (shopifyOutboundShipping.status === 'missing') shopifyMissing.push('Outbound Shipping / Weight');

  const shopifyTotalFees =
    shopifyPaymentFee.status === 'missing' || shopifyOutboundShipping.status === 'missing'
      ? { value: null, status: 'missing', source: 'Requires selling price and outbound shipping/weight' }
      : {
          value: round2(
            shopifyPaymentFee.value + shopifyOutboundShipping.value + (shopifyCpa.value || 0) + (returnBuffer.value || 0)
          ),
          status: combineStatus(
            shopifyPaymentFee.status,
            shopifyOutboundShipping.status,
            shopifyCpa.value > 0 ? shopifyCpa.status : 'verified',
            returnBuffer.status
          ),
          source: 'Shopify Payment Fee + Outbound Fulfillment Shipping + Ad CPA + Returns buffer',
        };

  let shopifyNetProfit, shopifyMarginPct, shopifyRoiPct, shopifyBreakEvenPrice, shopifyBreakEvenUnits;

  if (landedUnitCost.status !== 'missing' && shopifyOutboundShipping.status !== 'missing') {
    const fixedPerUnit =
      landedUnitCost.value +
      shopifyOutboundShipping.value +
      shopifyPlan.fixed +
      (shopifyCpa.value || 0);
    const bePrice = fixedPerUnit / (1 - effectivePaymentRate - returnBufferPct);
    shopifyBreakEvenPrice = {
      value: round2(bePrice),
      status: combineStatus(landedUnitCost.status, shopifyOutboundShipping.status),
      source: `Exact break-even price covering landed cost, shipping, CPA & ${round2(effectivePaymentRate * 100)}% fee`,
    };
  } else {
    shopifyBreakEvenPrice = {
      value: null,
      status: 'missing',
      source: 'Requires landed cost and outbound shipping/weight',
    };
  }

  if (shopifyMissing.length === 0 && shopifyTotalFees.value !== null && landedUnitCost.value !== null) {
    const net = round2(sellingPrice.value - landedUnitCost.value - shopifyTotalFees.value);
    const margin = sellingPrice.value > 0 ? round2((net / sellingPrice.value) * 100) : null;
    const roi = landedUnitCost.value > 0 ? round2((net / landedUnitCost.value) * 100) : null;
    const overallStatus = combineStatus(sellingPrice.status, landedUnitCost.status, shopifyTotalFees.status);

    shopifyNetProfit = { value: net, status: overallStatus, source: 'Selling Price − Landed Cost − Shopify Fees & Shipping' };
    shopifyMarginPct = { value: margin, status: overallStatus, source: 'Net Profit ÷ Selling Price × 100' };
    shopifyRoiPct = { value: roi, status: overallStatus, source: 'Net Profit ÷ Landed Unit Cost × 100' };

    const investment = fixedLaunchCost + (moq > 0 ? moq * landedUnitCost.value : 0);
    if (investment > 0 && net > 0) {
      shopifyBreakEvenUnits = {
        value: Math.ceil(investment / net),
        status: overallStatus,
        source: `Units needed to recover $${round2(investment)} (MOQ + launch budget)`,
      };
    } else if (net <= 0) {
      shopifyBreakEvenUnits = {
        value: null,
        status: overallStatus,
        source: 'Unprofitable at current price — cannot break even',
      };
    } else {
      shopifyBreakEvenUnits = {
        value: 1,
        status: overallStatus,
        source: 'Profitable from unit 1 (no fixed launch/MOQ capital entered)',
      };
    }
  } else {
    const uniqueMissing = [...new Set(shopifyMissing)];
    const msg = `To finish the real numbers, add: ${uniqueMissing.join(', ')}`;
    shopifyNetProfit = { value: null, status: 'missing', source: msg, missingDependencies: uniqueMissing };
    shopifyMarginPct = { value: null, status: 'missing', source: msg, missingDependencies: uniqueMissing };
    shopifyRoiPct = { value: null, status: 'missing', source: msg, missingDependencies: uniqueMissing };
    shopifyBreakEvenUnits = { value: null, status: 'missing', source: msg, missingDependencies: uniqueMissing };
  }

  // ==================== TIKTOK SHOP & eBay CHANNELS ====================
  // Percentage-driven marketplaces share the Shopify fulfilment cost basis (3PL outbound) but
  // carry their own commission stacks. Both are labelled with the exact published rates.
  const buildMarketplaceChannel = ({
    label,
    rate,
    fixed,
    paymentRate = 0,
    creatorRate,
    creatorLabel,
    rateLabel,
    paymentLabel = 'Payment processing',
  }) => {
    if (sellingPrice.status === 'missing') {
      const miss = {
        value: null,
        status: 'missing',
        source: `Selling price required (${label} fees)`,
        missingDependencies: ['Selling Price'],
      };
      return { summary: { totalFees: miss, netProfit: miss, marginPct: miss, roiPct: miss, breakEvenPrice: miss, breakEvenUnits: miss }, rate };
    }
    const marketFee = {
      value: round2(sellingPrice.value * rate),
      status: combineStatus(sellingPrice.status, 'verified'),
      source: `${rateLabel} (${round2(rate * 100)}% of selling price)`,
    };
    // Payment processing is its own line so the ledger adds up exactly (never hidden in a total).
    const paymentFee = {
      value: round2(sellingPrice.value * paymentRate + fixed),
      status: combineStatus(sellingPrice.status, 'verified'),
      source: `${paymentLabel} (${round2(paymentRate * 100)}% + $${fixed.toFixed(2)} per order)`,
    };
    const creatorFee = creatorRate > 0
      ? {
          value: round2(sellingPrice.value * creatorRate),
          status: 'estimated',
          source: `${creatorLabel} (${round2(creatorRate * 100)}% of selling price)`,
        }
      : { value: 0, status: 'verified', source: 'No creator/affiliate commission applied' };
    const ship = shopifyOutboundShipping;
    const fees = {
      value: round2(marketFee.value + paymentFee.value + creatorFee.value + ship.value + (returnBuffer.value || 0)),
      status: combineStatus(marketFee.status, ship.status, returnBuffer.status),
      source: 'Marketplace commission + payment processing + creator commission + outbound fulfilment',
    };
    const totalRate = rate + paymentRate + creatorRate;
    if (landedUnitCost.status === 'missing' || ship.status === 'missing') {
      const miss = { value: null, status: 'missing', source: 'Requires supplier cost and weight', missingDependencies: ['Landed Cost', 'Weight'] };
      return { summary: { totalFees: fees, netProfit: miss, marginPct: miss, roiPct: miss, breakEvenPrice: miss, breakEvenUnits: miss }, rate: totalRate };
    }
    const net = round2(sellingPrice.value - landedUnitCost.value - fees.value);
    const margin = sellingPrice.value > 0 ? round2((net / sellingPrice.value) * 100) : null;
    const roi = landedUnitCost.value > 0 ? round2((net / landedUnitCost.value) * 100) : null;
    const status = combineStatus(sellingPrice.status, landedUnitCost.status, fees.status);
    const bePrice = round2((landedUnitCost.value + ship.value + fixed) / (1 - totalRate - returnBufferPct));
    return {
      summary: {
        marketplaceFee: marketFee,
        paymentFee,
        ...(creatorRate > 0 ? { creatorCommission: creatorFee } : {}),
        outboundShipping: ship,
        returnBuffer,
        totalFees: fees,
        netProfit: { value: net, status, source: `Selling Price − Landed Cost − ${label} fees` },
        marginPct: { value: margin, status, source: 'Net Profit ÷ Selling Price × 100' },
        roiPct: { value: roi, status, source: 'Net Profit ÷ Landed Unit Cost × 100' },
        breakEvenPrice: { value: bePrice, status, source: `Break-even covering landed cost, fulfilment and ${round2(totalRate * 100)}% total commission` },
        breakEvenUnits: { value: 1, status, source: 'Profitable from unit 1 (no fixed launch/MOQ capital entered)' },
      },
      rate: totalRate,
    };
  };

  const tiktokRate = Number(input.creatorCommissionPct ?? MARKETPLACE_FEES.tiktok.defaultCreatorRate * 100) / 100;
  const tiktokChannel = buildMarketplaceChannel({
    label: 'TikTok Shop',
    rate: MARKETPLACE_FEES.tiktok.referralRate,
    fixed: MARKETPLACE_FEES.tiktok.paymentFixed,
    paymentRate: MARKETPLACE_FEES.tiktok.paymentRate,
    creatorRate: Number.isFinite(tiktokRate) ? tiktokRate : MARKETPLACE_FEES.tiktok.defaultCreatorRate,
    creatorLabel: 'Creator / affiliate commission',
    rateLabel: 'TikTok Shop referral commission',
    paymentLabel: 'TikTok Shop payment processing',
  });
  const ebayChannel = buildMarketplaceChannel({
    label: 'eBay',
    rate: MARKETPLACE_FEES.ebay.finalValueRate,
    fixed: MARKETPLACE_FEES.ebay.paymentFixed,
    paymentRate: MARKETPLACE_FEES.ebay.paymentRate,
    creatorRate: 0,
    creatorLabel: 'Promoted listings',
    rateLabel: 'eBay final value fee',
    paymentLabel: 'eBay per-order fee',
  });
  const tiktokSummary = tiktokChannel.summary;
  const ebaySummary = ebayChannel.summary;
  const marketplaceTotalRate =
    platform === 'tiktok' ? tiktokChannel.rate : platform === 'ebay' ? ebayChannel.rate : 0;

  const amazonSummary = {
    referralFee: amazonReferralFee,
    returnBuffer,
    fbaFulfillmentFee: amazonFbaFulfillment,
    storageFee: amazonStorageFee,
    adSpend: amazonAdSpend,
    totalFees: amazonTotalFees,
    netProfit: amazonNetProfit,
    marginPct: amazonMarginPct,
    roiPct: amazonRoiPct,
    breakEvenPrice: amazonBreakEvenPrice,
    breakEvenUnits: amazonBreakEvenUnits,
  };

  const shopifySummary = {
    paymentFee: shopifyPaymentFee,
    returnBuffer,
    outboundShipping: shopifyOutboundShipping,
    adCpa: shopifyCpa,
    totalFees: shopifyTotalFees,
    netProfit: shopifyNetProfit,
    marginPct: shopifyMarginPct,
    roiPct: shopifyRoiPct,
    breakEvenPrice: shopifyBreakEvenPrice,
    breakEvenUnits: shopifyBreakEvenUnits,
  };

  const activeSummary =
    platform === 'shopify'
      ? shopifySummary
      : platform === 'tiktok'
      ? (tiktokSummary)
      : platform === 'ebay'
      ? (ebaySummary)
      : amazonSummary;

  // Data Integrity Audit across core inputs + active fees
  const auditedFields = [
    { key: 'sellingPrice', label: 'Selling Price', ...sellingPrice },
    { key: 'supplierCost', label: 'Supplier Cost', ...supplierCost },
    { key: 'weightLb', label: 'Product Weight', ...weightLb },
    { key: 'inboundShipping', label: 'Inbound Shipping', ...inboundShipping },
    ...(platform === 'amazon'
      ? [
          { key: 'referralFee', label: 'Amazon Referral Fee', ...amazonReferralFee },
          { key: 'fbaFulfillmentFee', label: 'FBA Fulfillment Fee', ...amazonFbaFulfillment },
          { key: 'storageFee', label: 'FBA Storage Fee', ...amazonStorageFee },
        ]
      : platform === 'tiktok'
      ? [
          { key: 'marketplaceFee', label: 'TikTok Referral Commission', ...(tiktokSummary.marketplaceFee || shopifyPaymentFee) },
          { key: 'creatorCommission', label: 'Creator / Affiliate Commission', ...(tiktokSummary.creatorCommission || shopifyPaymentFee) },
          { key: 'outboundShipping', label: 'Outbound Fulfilment', ...shopifyOutboundShipping },
        ]
      : platform === 'ebay'
      ? [
          { key: 'marketplaceFee', label: 'eBay Final Value Fee', ...(ebaySummary.marketplaceFee || shopifyPaymentFee) },
          { key: 'outboundShipping', label: 'Outbound Shipping', ...shopifyOutboundShipping },
        ]
      : [
          { key: 'paymentFee', label: 'Shopify Payment Fee', ...shopifyPaymentFee },
          { key: 'outboundShipping', label: 'Outbound Shipping', ...shopifyOutboundShipping },
        ]),
  ];

  const counts = { verified: 0, estimated: 0, missing: 0 };
  for (const f of auditedFields) {
    if (f.status === 'verified') counts.verified++;
    else if (f.status === 'estimated') counts.estimated++;
    else counts.missing++;
  }

  // Price Sensitivity Matrix (-10%, Base, +10%) for Expandable Analysis
  const sensitivity = [];
  if (sellingPrice.value !== null && landedUnitCost.value !== null && activeSummary.totalFees.value !== null) {
    for (const delta of [-0.1, 0, 0.1]) {
      const testPrice = round2(sellingPrice.value * (1 + delta));
      let testFees;
      if (platform === 'tiktok' || platform === 'ebay') {
        const commission = round2(testPrice * marketplaceTotalRate);
        const fixedFee = platform === 'ebay' ? MARKETPLACE_FEES.ebay.paymentFixed : 0;
        testFees = round2(commission + fixedFee + shopifyOutboundShipping.value);
      } else if (platform === 'amazon') {
        const ref = round2(category.referralFn(testPrice));
        const ad = adTacosRate > 0 ? round2(testPrice * adTacosRate) : 0;
        testFees = round2(ref + amazonFbaFulfillment.value + amazonStorageFee.value + ad);
      } else {
        const pay = round2(testPrice * effectivePaymentRate + shopifyPlan.fixed);
        testFees = round2(pay + shopifyOutboundShipping.value + (shopifyCpa.value || 0));
      }
      const testProfit = round2(testPrice - landedUnitCost.value - testFees);
      const testMargin = testPrice > 0 ? round2((testProfit / testPrice) * 100) : null;
      const testRoi = landedUnitCost.value > 0 ? round2((testProfit / landedUnitCost.value) * 100) : null;
      sensitivity.push({
        scenario: delta === 0 ? 'Current Price' : delta < 0 ? '-10% Price Drop' : '+10% Price Increase',
        price: testPrice,
        netProfit: testProfit,
        marginPct: testMargin,
        roiPct: testRoi,
      });
    }
  }

  return {
    platform,
    category: categoryKey,
    categoryLabel: category.label,
    shopifyPlan: shopifyPlanKey,
    shippingMode,
    /** Returns / refunds / damage buffer applied to every channel (0 when the user leaves it off). */
    returnBufferPct,
    returnBuffer,
    inputs: {
      sellingPrice,
      supplierCost,
      weightLb,
      inboundShipping,
      customsDuty,
      landedUnitCost,
    },
    amazon: amazonSummary,
    shopify: shopifySummary,
    tiktok: tiktokSummary,
    ebay: ebaySummary,
    active: activeSummary,
    sensitivity,
    dataIntegrity: {
      counts,
      total: auditedFields.length,
      scorePct: Math.round(((counts.verified + counts.estimated * 0.5) / auditedFields.length) * 100),
      fields: auditedFields,
    },
  };
}
