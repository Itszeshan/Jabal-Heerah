import type { Locale } from "@/types/content";

const numberFormat = new Intl.NumberFormat("en-AE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatAed(value: number, _locale: Locale): string {
  const amount = numberFormat.format(value);
  // Always show literal "AED" (EN + AR) — owner requirement.
  return `AED ${amount}`;
}

export function formatAedPlain(value: number): string {
  return numberFormat.format(value);
}
