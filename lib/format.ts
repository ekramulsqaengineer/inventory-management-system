/**
 * Centralized formatting helpers.
 *
 * Currency: Bangladeshi Taka (৳ / BDT) — use `formatCurrency` everywhere a
 * monetary value is displayed. Keep calculations numeric; format only at the
 * presentation boundary.
 */

const formatter = new Intl.NumberFormat("en-BD", {
  style: "currency",
  currency: "BDT",
  // narrowSymbol yields the actual ৳ glyph (plain "symbol" prints "BDT").
  currencyDisplay: "narrowSymbol",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatCurrency(amount: number | null | undefined): string {
  const value = Number(amount ?? 0);
  return Number.isFinite(value) ? formatter.format(value) : formatter.format(0);
}

/** Whole-taka variant for summary tiles/KPIs when decimals are undesirable. */
const formatterWhole = new Intl.NumberFormat("en-BD", {
  style: "currency",
  currency: "BDT",
  currencyDisplay: "narrowSymbol",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatCurrencyWhole(amount: number | null | undefined): string {
  const value = Number(amount ?? 0);
  return Number.isFinite(value) ? formatterWhole.format(value) : formatterWhole.format(0);
}
