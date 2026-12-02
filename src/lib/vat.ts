import { site } from "../../config/site";

export type OrderTotals = {
  /** Product prices before VAT when prices exclude VAT; net of VAT when prices include VAT. */
  subtotal: number;
  vat: number;
  total: number;
  /** True when listed product prices already include VAT. */
  pricesIncludeVat: boolean;
  vatRate: number;
};

function roundAed(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Break a cart subtotal into product total, 5% VAT, and grand total. */
export function orderTotals(productsTotal: number): OrderTotals {
  const vatRate = site.vatRate;
  const pricesIncludeVat = site.pricesIncludeVat;
  if (pricesIncludeVat) {
    const total = roundAed(productsTotal);
    const subtotal = roundAed(total / (1 + vatRate));
    const vat = roundAed(total - subtotal);
    return { subtotal, vat, total, pricesIncludeVat, vatRate };
  }
  const subtotal = roundAed(productsTotal);
  const vat = roundAed(subtotal * vatRate);
  const total = roundAed(subtotal + vat);
  return { subtotal, vat, total, pricesIncludeVat, vatRate };
}
