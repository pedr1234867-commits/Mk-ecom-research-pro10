export interface Destination {
  key: string;
  label: string;
  flag: string;
  airDays: string;
  seaDays: string;
}

export interface ShippingMethod {
  key: string;
  label: string;
  short: string;
}

export declare const DESTINATIONS: Destination[];
export declare const SHIPPING_METHODS: ShippingMethod[];

export declare function quantityDiscount(qty: number): number;

export interface FreightEstimate {
  perUnitUsd: number;
  totalUsd: number;
  method: string;
  methodLabel: string;
  destination: string;
  destinationLabel: string;
  transit: string;
  weightKg: number;
  qty: number;
  discount: number;
  note: string;
}

export declare function estimateDdpPerUnit(options?: {
  weightKg?: number;
  qty?: number;
  destination?: string;
  method?: string;
}): FreightEstimate;

export declare function estimateOrderFreight(options?: {
  weightKg?: number;
  qty?: number;
  destination?: string;
  method?: string;
}): FreightEstimate;
