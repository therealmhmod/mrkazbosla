import { cn } from "@/lib/utils";

import { initialsOf } from "./format";

export function Avatar({
  name,
  color = "#9A7208",
  className,
}: {
  name: string;
  color?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex w-9 h-9 text-xs items-center justify-center rounded-full font-semibold shrink-0",
        className,
      )}
      style={{ background: `${color}1A`, color }}
      aria-hidden="true"
    >
      {initialsOf(name)}
    </span>
  );
}
