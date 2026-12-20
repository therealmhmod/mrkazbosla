// Money handling: integer piasters in TypeScript, numeric(12,2) EGP in the
// database. Floating point is never used for money math.

/** Amount in piasters (1 EGP = 100 piasters). Always an integer. */
export type Piasters = number;

export function piasters(value: number): Piasters {
  if (!Number.isSafeInteger(value)) {
    throw new Error("Money amount must be an integer number of piasters.");
  }
  return value;
}

/**
 * Parse a decimal EGP string like "220", "220.5" or "220.50" (as produced by
 * forms and by Postgres numeric columns) into piasters using string math.
 */
export function parseToPiasters(input: string): Piasters {
  const text = input.trim().replace(/,/g, "");
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) {
    throw new Error(`Invalid money amount: ${JSON.stringify(input)}`);
  }
  const [, sign, poundsText, fractionText = ""] = match;
  const pounds = Number(poundsText);
  const fraction = Number((fractionText + "00").slice(0, 2));
  const total = pounds * 100 + fraction;
  if (!Number.isSafeInteger(total)) {
    throw new Error("Money amount is too large.");
  }
  return sign === "-" ? -total : total;
}

/** Piasters -> canonical decimal string for numeric(12,2) columns ("-220.50"). */
export function piastersToDecimalString(value: Piasters): string {
  piasters(value);
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export function addPiasters(a: Piasters, b: Piasters): Piasters {
  return piasters(a + b);
}

export function subtractPiasters(a: Piasters, b: Piasters): Piasters {
  return piasters(a - b);
}

/**
 * Center share for a finalized session: final price (after discount) minus the
 * specialist's fixed share. The center absorbs discounts, so this can go
 * negative when a large discount is granted — reporting must show that as-is.
 */
export function centerSharePiasters(finalPrice: Piasters, specialistShare: Piasters): Piasters {
  return piasters(finalPrice - specialistShare);
}

/** Service setup rule before discounts: a specialist share may not exceed the price. */
export function isShareWithinPrice(price: Piasters, specialistShare: Piasters): boolean {
  return specialistShare >= 0 && specialistShare <= price;
}

/** Grouped Western digits without currency, e.g. 1234 -> "1,234", -450 -> "-450". */
export function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}

/** Piasters -> "{amount} ج.م" display text, e.g. 22000 -> "220 ج.م". */
export function formatMoney(value: Piasters): string {
  piasters(value);
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  const pounds = Math.floor(abs / 100);
  const remainder = abs % 100;
  const amount =
    remainder === 0
      ? `${sign}${formatNumber(pounds)}`
      : `${sign}${formatNumber(pounds)}.${String(remainder).padStart(2, "0")}`;
  return `${amount} ج.م`;
}
