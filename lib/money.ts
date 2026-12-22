// Money is stored as plain text ("1200" or "1200.50") and worked with in whole cents, so
// totals never pick up rounding errors.

/** Reads "$1,200.50" as 120050. Null if it isn't an amount. */
export function parseCents(raw: string | undefined): number | null {
  const text = (raw ?? "").replace(/[$,\s]/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(text)) return null;
  return Math.round(Number(text) * 100);
}

/** An amount that might be blank: blank and anything unreadable count as nothing. */
export function centsOr0(raw: string | undefined): number {
  return parseCents(raw) ?? 0;
}

/** 120050 → "$1,200.50"; whole dollars leave off the cents. */
export function formatCents(cents: number): string {
  const whole = cents % 100 === 0;
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
}

/** 120050 → "1200.50", the way it's stored. */
export function storeCents(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}
