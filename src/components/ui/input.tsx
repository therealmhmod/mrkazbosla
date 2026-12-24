import { ChevronDown } from "lucide-react";
import type { InputHTMLAttributes, ReactNode, Ref, TextareaHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

export const inputClassName =
  "h-11 w-full rounded-lg border border-line bg-card px-3 text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary aria-[invalid=true]:border-red-500";

export function Input({
  className,
  dir,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  // In an RTL page, an input with dir="ltr" (numbers, phones, emails, dates)
  // should align its value to the RTL inline-start edge (physical right), which
  // is logical `text-end` when the element itself has dir="ltr".
  const alignClass = dir === "ltr" ? "text-end" : "text-start";
  return (
    <input
      dir={dir}
      className={cn(inputClassName, alignClass, className)}
      {...props}
    />
  );
}

/**
 * Shared RTL-safe field container for inputs with prefixes, suffixes, unit
 * labels ("أيام", "ج.م"), icons, shortcut badges, or action buttons.
 *
 * Addons and the input are separate flex siblings inside one bordered
 * container (inheriting `dir="rtl"`), so text can NEVER overlap an addon.
 */
export function InputGroup({
  startAddon,
  endAddon,
  containerClassName,
  className,
  dir,
  noSpin,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  ref?: Ref<HTMLInputElement>;
  startAddon?: ReactNode;
  endAddon?: ReactNode;
  containerClassName?: string;
  /** Hide native number spin arrows so they never crowd unit labels. */
  noSpin?: boolean;
}) {
  const alignClass = dir === "ltr" ? "text-end" : "text-start";
  return (
    <div
      className={cn(
        "flex h-11 w-full items-center rounded-lg border border-line bg-card transition-colors focus-within:ring-2 focus-within:ring-primary/25 focus-within:border-primary has-[input[aria-invalid=true]]:border-red-500",
        containerClassName,
      )}
    >
      {startAddon ? (
        <div className="flex shrink-0 items-center ps-3 pe-1 text-sm text-muted">
          {startAddon}
        </div>
      ) : null}
      <input
        dir={dir}
        className={cn(
          "min-w-0 flex-1 h-full bg-transparent px-3 text-sm text-ink placeholder:text-muted/70 overflow-hidden text-ellipsis focus:outline-none disabled:opacity-50",
          startAddon && "ps-1.5",
          endAddon && "pe-1.5",
          alignClass,
          noSpin && "bousla-no-spin",
          className,
        )}
        {...props}
      />
      {endAddon ? (
        <div className="flex shrink-0 items-center ps-1.5 pe-3 text-sm text-muted">
          {endAddon}
        </div>
      ) : null}
    </div>
  );
}

export function Textarea({ className, rows = 4, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      rows={rows}
      className={cn(
        "w-full rounded-lg border border-line bg-card p-3 text-sm leading-relaxed text-ink text-start placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary aria-[invalid=true]:border-red-500",
        className,
      )}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative flex w-full items-center">
      <select
        className={cn(
          inputClassName,
          "appearance-none text-start pe-9 overflow-hidden text-ellipsis",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted"
        aria-hidden="true"
      />
    </div>
  );
}
