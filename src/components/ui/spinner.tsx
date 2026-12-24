import { cn } from "@/lib/utils";

/**
 * Consistent inline loading spinner. Uses plain CSS animation (`.bousla-spin`)
 * which stops automatically under `prefers-reduced-motion: reduce`.
 */
export function Spinner({
  size = "sm",
  className,
}: {
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const dim =
    size === "xs"
      ? "w-3.5 h-3.5 border-[1.75px]"
      : size === "sm"
        ? "w-4 h-4 border-2"
        : size === "md"
          ? "w-5 h-5 border-2"
          : "w-6 h-6 border-[2.5px]";

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block shrink-0 rounded-full border-current border-t-transparent bousla-spin",
        dim,
        className,
      )}
    />
  );
}
