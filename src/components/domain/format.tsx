import { formatMoney, formatNumber, type Piasters } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Money with Western digits kept LTR inside RTL text: "220 ج.م". */
export function Money({ piasters: value, className }: { piasters: Piasters; className?: string }) {
  const text = formatMoney(value);
  const match = /^(-?[\d,.]+) (.*)$/.exec(text);
  if (!match) return <span className={cn("whitespace-nowrap", className)}>{text}</span>;
  return (
    <span className={cn("whitespace-nowrap", className)}>
      <span dir="ltr" className="tabular-nums">
        {match[1]}
      </span>{" "}
      {match[2]}
    </span>
  );
}

/** Phone numbers always LTR tabular. */
export function Phone({ value, className }: { value: string; className?: string }) {
  return (
    <span dir="ltr" className={cn("tabular-nums whitespace-nowrap", className)}>
      {value}
    </span>
  );
}

/** Western-digit numbers inside RTL text. */
export function Num({ value, className }: { value: number | string; className?: string }) {
  const text = typeof value === "number" ? formatNumber(value) : value;
  return (
    <span dir="ltr" className={cn("tabular-nums", className)}>
      {text}
    </span>
  );
}

export function initialsOf(name: string): string {
  return name
    .replace(/^(د\.|أ\.)\s*/, "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join(" ");
}
