import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

export const inputClassName =
  "h-11 w-full rounded-lg border border-line bg-card px-3 text-sm text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary aria-[invalid=true]:border-red-500";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(inputClassName, className)} {...props} />;
}

export function Textarea({ className, rows = 4, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      rows={rows}
      className={cn(
        "w-full rounded-lg border border-line bg-card p-3 text-sm leading-relaxed text-ink placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary aria-[invalid=true]:border-red-500",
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
    <select className={cn(inputClassName, "appearance-none pe-9", className)} {...props}>
      {children}
    </select>
  );
}
