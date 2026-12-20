import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center rounded-lg font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-50 disabled:pointer-events-none",
  {
    variants: {
      variant: {
        primary: "bg-primary-gradient shadow-sm",
        accent: "bg-accent text-white hover:bg-accent-600",
        outline: "bg-card text-ink border border-line hover:bg-subtle",
        ghost: "text-ink hover:bg-subtle",
        soft: "bg-primary-50 text-primary-700 hover:bg-primary-100",
        danger: "bg-red-600 text-white hover:bg-red-700",
        dangerSoft: "bg-red-50 text-red-700 hover:bg-red-100",
        success: "bg-green-50 text-green-700 hover:bg-green-100",
      },
      size: {
        sm: "h-8 px-3 text-xs gap-1.5",
        md: "h-10 px-4 text-sm gap-2",
        lg: "h-12 px-5 text-base gap-2",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: { variant: "outline", size: "md" },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return (
    <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  );
}

export { buttonVariants };
