/**
 * Normalize Arabic-Indic (٠-٩) and Eastern Arabic-Indic/Persian (۰-۹) digits
 * plus Arabic decimal separator (٫) to standard Western digits (0-9, .).
 * Preserves all other characters so phone numbers, amounts, and durations
 * pasted from Arabic keyboards work seamlessly.
 */
export function normalizeDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".");
}
