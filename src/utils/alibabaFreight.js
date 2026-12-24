/**
 * DDP FREIGHT ESTIMATOR — Alibaba sourcing (Task 52)
 * ------------------------------------------------------------------------------------------
 * Per-unit delivered-duty-paid freight from a rate card, not a single static guess:
 *   destination country × shipping method × product weight × order quantity (volume discount).
 *
 * Rate cards are typical 2026 China-origin DDP consolidator rates (USD). They are deliberately
 * conservative and are labelled "est." in the UI — the supplier's own quote always wins, which is
 * why the profit modal can also print a ready-to-send RFQ asking for the exact DDP rate.
 */

export const DESTINATIONS = [
  { key: 'USA', label: 'USA', flag: '🇺🇸', airDays: '7-10d', seaDays: '25-35d' },
  { key: 'UK', label: 'UK', flag: '🇬🇧', airDays: '7-10d', seaDays: '28-38d' },
  { key: 'UAE', label: 'UAE', flag: '🇦🇪', airDays: '5-8d', seaDays: '20-28d' },
  { key: 'Pakistan', label: 'Pakistan', flag: '🇵🇰', airDays: '6-9d', seaDays: '22-30d' },
];

export const SHIPPING_METHODS = [
  { key: 'air', label: 'Air DDP 7-10d', short: 'Air DDP' },
  { key: 'sea', label: 'Sea DDP 25-35d', short: 'Sea DDP' },
];

const AIR_RATES = {
  USA: { base: 2.4, perKg: 5.2, min: 1.6 },
  UK: { base: 2.2, perKg: 4.9, min: 1.5 },
  UAE: { base: 1.7, perKg: 3.8, min: 1.1 },
  Pakistan: { base: 1.1, perKg: 2.6, min: 0.8 },
};

const SEA_RATES = {
  USA: { base: 0.75, perKg: 1.35, min: 0.6 },
  UK: { base: 0.7, perKg: 1.3, min: 0.55 },
  UAE: { base: 0.55, perKg: 1.05, min: 0.45 },
  Pakistan: { base: 0.4, perKg: 0.85, min: 0.35 },
};

/** Higher volume = better per-unit rate (consolidator break points). */
export function quantityDiscount(qty) {
  const n = Number(qty) || 0;
  if (n >= 1000) return 0.78;
  if (n >= 500) return 0.84;
  if (n >= 200) return 0.9;
  if (n >= 100) return 0.95;
  if (n >= 50) return 0.98;
  return 1;
}

const round2 = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) / 100 : null);

/**
 * Estimated DDP freight per unit.
 * @returns {{ perUnitUsd:number, totalUsd:number, method:string, destination:string, weightKg:number, qty:number, discount:number, transit:string, note:string }}
 */
export function estimateDdpPerUnit({
  weightKg = 0.6,
  qty = 100,
  destination = 'USA',
  method = 'air',
} = {}) {
  const weight = Math.max(0.02, Number(weightKg) || 0.02);
  const quantity = Math.max(1, Math.round(Number(qty) || 1));
  const dest = DESTINATIONS.find((d) => d.key === destination) || DESTINATIONS[0];
  const rateCard = method === 'sea' ? SEA_RATES : AIR_RATES;
  const rate = rateCard[dest.key] || rateCard.USA;
  const discount = quantityDiscount(quantity);
  const raw = rate.base + weight * rate.perKg;
  const perUnit = round2(Math.max(rate.min, raw * discount));
  const transit = method === 'sea' ? dest.seaDays : dest.airDays;
  return {
    perUnitUsd: perUnit,
    totalUsd: round2(perUnit * quantity),
    method: method === 'sea' ? 'sea' : 'air',
    methodLabel: method === 'sea' ? 'Sea DDP' : 'Air DDP',
    destination: dest.key,
    destinationLabel: dest.label,
    transit,
    weightKg: Math.round(weight * 100) / 100,
    qty: quantity,
    discount,
    note: `${method === 'sea' ? 'Sea' : 'Air'} DDP to ${dest.label} · $${rate.base.toFixed(2)} handling + ${weight} kg × $${rate.perKg.toFixed(2)}/kg · ${Math.round((1 - discount) * 100)}% volume discount at ${quantity} pcs · ${transit} transit`,
  };
}

/** Total order freight for the whole RFQ quantity. */
export function estimateOrderFreight(opts = {}) {
  const est = estimateDdpPerUnit(opts);
  return { ...est, totalUsd: round2(est.perUnitUsd * Math.max(1, Math.round(Number(opts.qty) || 1))) };
}
