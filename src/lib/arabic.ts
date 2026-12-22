// Arabic text and digit normalization for search and matching.
// Mirrors the SQL normalize_arabic() function used in indexed client search.

const ARABIC_INDIC_DIGITS: Record<string, string> = {
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
};

/**
 * Normalize Arabic text for tolerant search:
 * - أ إ آ ٱ -> ا
 * - ى -> ي
 * - ة -> ه
 * - Strip tashkeel (diacritics \u064B-\u065F, \u0670) and tatweel (\u0640)
 * - Convert Arabic-Indic / Persian digits to Western 0-9
 * - Lowercase & collapse whitespace
 */
export function normalizeArabic(input: string): string {
  return input
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_INDIC_DIGITS[ch] ?? ch)
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}
