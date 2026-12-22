/**
 * Normalize an Egyptian mobile number to international wa.me digits
 * (20 + 10 digits starting 10/11/12/15). Accepts 01…, +20…, 0020… and
 * numbers with spaces/dashes. Returns null when invalid.
 */
export function normalizeEgyptianWhatsApp(input: string): string | null {
  let digits = input.trim().replace(/[\s\-()]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("0020")) digits = digits.slice(2);
  if (digits.startsWith("0") && !digits.startsWith("02")) {
    digits = `20${digits.slice(1)}`;
  }
  return /^20(10|11|12|15)\d{8}$/.test(digits) ? digits : null;
}

export type WhatsAppTemplateVars = {
  client_name: string;
  specialist_name: string;
  last_session_date: string;
  center_phone: string;
};

/** Fill {client_name} etc. placeholders; unknown placeholders are left as-is. */
export function renderWhatsAppTemplate(template: string, vars: WhatsAppTemplateVars): string {
  return template
    .replaceAll("{client_name}", vars.client_name)
    .replaceAll("{specialist_name}", vars.specialist_name)
    .replaceAll("{last_session_date}", vars.last_session_date)
    .replaceAll("{center_phone}", vars.center_phone);
}

/** wa.me link with the rendered message URL-encoded, or null for invalid numbers. */
export function buildWhatsAppLink(
  phone: string,
  template: string,
  vars: WhatsAppTemplateVars,
): string | null {
  const normalized = normalizeEgyptianWhatsApp(phone);
  if (!normalized) return null;
  const text = renderWhatsAppTemplate(template, vars);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}
