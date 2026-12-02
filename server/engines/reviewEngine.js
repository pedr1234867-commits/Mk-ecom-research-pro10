/**
 * Professional Executive Product Review & Expandable Full Analysis Engine
 *
 * Produces:
 * 1. Short, scannable professional review (2-3 crisp sentences + 3 key bullets + verdict badge)
 * 2. Expandable Full Analysis (financial audit, Amazon vs Shopify comparison, IP/counterfeit deep dive, next actions)
 */

export function generateProductReview(product = {}, financials, authenticity) {
  const title = product.title || 'Unnamed Product';
  const active = financials.active;
  const platformLabel = financials.platform === 'shopify' ? 'Shopify DTC' : 'Amazon FBA';

  const netProfit = active.netProfit.value;
  const marginPct = active.marginPct.value;
  const roiPct = active.roiPct.value;
  const breakEvenPrice = active.breakEvenPrice.value;
  const missingCount = financials.dataIntegrity.counts.missing;
  const verifiedCount = financials.dataIntegrity.counts.verified;
  const estimatedCount = financials.dataIntegrity.counts.estimated;

  // Determine professional verdict
  let verdict = 'PROCEED WITH CAUTION';
  let verdictTone = 'amber'; // emerald | amber | rose | slate

  if (authenticity.level === 'CRITICAL') {
    verdict = 'DO NOT SOURCE';
    verdictTone = 'rose';
  } else if (netProfit === null || missingCount > 0) {
    verdict = 'ADD COST QUOTE';
    verdictTone = 'slate';
  } else if (netProfit <= 0 || marginPct < 10) {
    verdict = 'AVOID — LOW MARGIN';
    verdictTone = 'rose';
  } else if (authenticity.level === 'HIGH') {
    verdict = 'RESTRICTED BRAND';
    verdictTone = 'rose';
  } else if (marginPct >= 25 && roiPct >= 80 && authenticity.level === 'LOW') {
    verdict = 'STRONG CANDIDATE';
    verdictTone = 'emerald';
  } else if (marginPct >= 18 && roiPct >= 50 && authenticity.level !== 'HIGH') {
    verdict = 'VIABLE — VERIFY';
    verdictTone = 'emerald';
  } else {
    verdict = 'PROCEED WITH CAUTION';
    verdictTone = 'amber';
  }

  // Build crisp 2-3 sentence short review
  let shortSummary = '';
  const highlights = [];

  if (authenticity.level === 'CRITICAL') {
    const brandList = authenticity.matchedBrands.map((b) => b.brand).join(', ') || 'Protected Brand';
    shortSummary = `Critical counterfeit and IP risk detected (${brandList}, score ${authenticity.riskScore}/100). Unauthorized sourcing or reselling carries severe account suspension and payment freeze risk on Amazon and Shopify. Do not order inventory without direct brand authorization (LOA).`;
    highlights.push(`Brand Risk: CRITICAL (${authenticity.riskScore}/100) — ${authenticity.amazonGatingStatus}`);
    if (netProfit !== null) {
      highlights.push(`Projected ${platformLabel} unit profit: $${netProfit.toFixed(2)} (${marginPct}% margin) — invalid if stock is non-authentic`);
    } else {
      highlights.push(`Financials incomplete (${missingCount} missing field${missingCount > 1 ? 's' : ''}) — do not source before IP clearance`);
    }
    highlights.push(`Data audit: ${verifiedCount} verified · ${estimatedCount} estimated · ${missingCount} missing`);
  } else if (netProfit === null) {
    const missingNames = active.netProfit.missingDependencies?.join(', ') || 'Supplier Cost';
    shortSummary = `Verified ${platformLabel} retail pricing & fees are ready. Add your real ${missingNames.toLowerCase()} quote to calculate exact unit profit, ROI, and monthly/yearly net margin.`;
    highlights.push(`Needed for profit math: ${missingNames} (never guessed)`);
    if (breakEvenPrice !== null) {
      highlights.push(`Minimum break-even selling price: $${breakEvenPrice.toFixed(2)} (${active.breakEvenPrice.status.toUpperCase()})`);
    } else {
      highlights.push(`Add supplier cost to compute exact break-even price`);
    }
    highlights.push(`Brand authenticity risk: ${authenticity.level} (${authenticity.riskScore}/100)`);
  } else {
    const profitQuality =
      marginPct >= 25
        ? 'healthy unit economics'
        : marginPct >= 15
        ? 'moderate margins requiring tight ad control'
        : 'thin margins vulnerable to PPC or freight fluctuations';

    const dataCaveat =
      estimatedCount > 0
        ? ` Note: ${estimatedCount} cost input${estimatedCount > 1 ? 's are' : ' is'} currently estimated and should be confirmed with supplier quotes.`
        : ' All primary inputs are verified.';

    shortSummary = `${title} shows ${profitQuality} on ${platformLabel} at $${netProfit.toFixed(2)} net profit/unit (${marginPct}% margin, ${roiPct}% ROI) with ${authenticity.level.toLowerCase()} brand-authenticity risk.${dataCaveat}`;

    highlights.push(
      `${platformLabel} Profit: $${netProfit.toFixed(2)}/unit · ${marginPct}% margin · ${roiPct}% ROI (${active.netProfit.status.toUpperCase()})`
    );
    highlights.push(
      `Break-even price: $${breakEvenPrice !== null ? breakEvenPrice.toFixed(2) : 'N/A'} · Landed cost: $${financials.inputs.landedUnitCost.value?.toFixed(2) ?? 'N/A'}`
    );
    highlights.push(
      `Authenticity: ${authenticity.level} (${authenticity.riskScore}/100) · Data: ${verifiedCount}V / ${estimatedCount}E / ${missingCount}M`
    );
  }

  // Channel Comparison (Amazon FBA vs Shopify)
  const amzProfit = financials.amazon.netProfit.value;
  const shopProfit = financials.shopify.netProfit.value;
  let channelRecommendation = 'Enter complete cost, weight, and selling price data to compare Amazon FBA vs Shopify margins.';
  if (amzProfit !== null && shopProfit !== null) {
    const diff = Math.abs(amzProfit - shopProfit).toFixed(2);
    if (amzProfit > shopProfit + 0.5) {
      channelRecommendation = `Amazon FBA yields $${diff}/unit higher profit ($${amzProfit.toFixed(2)} vs $${shopProfit.toFixed(2)} on Shopify) due to lower FBA fulfillment costs vs standalone shipping, with built-in organic buyer intent.`;
    } else if (shopProfit > amzProfit + 0.5) {
      channelRecommendation = `Shopify DTC yields $${diff}/unit higher profit ($${shopProfit.toFixed(2)} vs $${amzProfit.toFixed(2)} on Amazon FBA) by avoiding Amazon's referral fee, provided customer acquisition cost (CPA) stays under $${(shopProfit - Math.max(0, amzProfit)).toFixed(2)}/order.`;
    } else {
      channelRecommendation = `Amazon FBA ($${amzProfit.toFixed(2)}/unit) and Shopify ($${shopProfit.toFixed(2)}/unit) have nearly identical unit margins — consider launching on Amazon for search demand and building Shopify for repeat customers.`;
    }
  }

  // Financial Commentary
  const financialBullets = [];
  if (financials.inputs.landedUnitCost.value !== null) {
    financialBullets.push(
      `Landed unit cost is $${financials.inputs.landedUnitCost.value.toFixed(2)} (${financials.inputs.landedUnitCost.status.toUpperCase()}) = Supplier $${financials.inputs.supplierCost.value?.toFixed(2)} + Shipping $${financials.inputs.inboundShipping.value?.toFixed(2)} + Duties $${(financials.inputs.customsDuty.value ?? 0).toFixed(2)}.`
    );
  } else {
    financialBullets.push(`Landed unit cost cannot be finalized yet (${financials.inputs.landedUnitCost.source}).`);
  }

  if (financials.platform === 'amazon') {
    if (financials.amazon.totalFees.value !== null) {
      financialBullets.push(
        `Amazon total fees are $${financials.amazon.totalFees.value.toFixed(2)}/unit: Referral $${financials.amazon.referralFee.value?.toFixed(2)} + FBA Fulfillment $${financials.amazon.fbaFulfillmentFee.value?.toFixed(2)} (${financials.amazon.fbaFulfillmentFee.sizeTier}) + Storage $${financials.amazon.storageFee.value?.toFixed(2)}.`
      );
    }
  } else {
    if (financials.shopify.totalFees.value !== null) {
      financialBullets.push(
        `Shopify total fulfillment & payment costs are $${financials.shopify.totalFees.value.toFixed(2)}/unit: Payment Processing $${financials.shopify.paymentFee.value?.toFixed(2)} + Outbound Shipping $${financials.shopify.outboundShipping.value?.toFixed(2)} + Ad CPA $${(financials.shopify.adCpa.value ?? 0).toFixed(2)}.`
      );
    }
  }

  if (breakEvenPrice !== null && financials.inputs.sellingPrice.value !== null) {
    const cushion = financials.inputs.sellingPrice.value - breakEvenPrice;
    const cushionPct = Math.round((cushion / financials.inputs.sellingPrice.value) * 100);
    financialBullets.push(
      cushion >= 0
        ? `Pricing cushion above break-even ($${breakEvenPrice.toFixed(2)}) is $${cushion.toFixed(2)} (${cushionPct}% room for discounts or PPC spend).`
        : `Current selling price ($${financials.inputs.sellingPrice.value.toFixed(2)}) is $${Math.abs(cushion).toFixed(2)} BELOW break-even ($${breakEvenPrice.toFixed(2)}). Increase price or reduce landed cost.`
    );
  }

  // Next Action Steps
  const nextSteps = [];
  if (authenticity.level === 'CRITICAL' || authenticity.level === 'HIGH') {
    nextSteps.push('Halt sourcing until brand authorization (LOA) or ungated private-label alternative is confirmed.');
  }
  if (missingCount > 0) {
    nextSteps.push(`Fill in the ${missingCount} missing field(s) using real supplier quotes or product packaging dimensions.`);
  }
  if (estimatedCount > 0) {
    nextSteps.push(`Request written EXW/DDP quotes from 3 verified Alibaba/1688 or domestic suppliers to convert ${estimatedCount} estimated cost(s) to verified.`);
  }
  if (authenticity.level === 'LOW' && netProfit !== null && marginPct >= 18) {
    nextSteps.push('Order a physical sample to confirm exact packaged weight/dimensions and verify customer review pain points before MOQ commitment.');
  }
  if (nextSteps.length === 0) {
    nextSteps.push('Validate monthly search demand and top competitor review counts before committing inventory capital.');
  }

  return {
    verdict,
    verdictTone,
    shortReview: {
      summary: shortSummary,
      highlights,
    },
    fullAnalysis: {
      financialBullets,
      channelRecommendation,
      authenticitySummary: {
        level: authenticity.level,
        score: authenticity.riskScore,
        amazonGatingStatus: authenticity.amazonGatingStatus,
        shopifyPolicyStatus: authenticity.shopifyPolicyStatus,
        topSignals: authenticity.signals.slice(0, 4),
      },
      dataAuditNote: `${verifiedCount} Verified · ${estimatedCount} Estimated · ${missingCount} Missing (${financials.dataIntegrity.scorePct}% completeness score).`,
      sensitivity: financials.sensitivity,
      nextSteps,
    },
  };
}
