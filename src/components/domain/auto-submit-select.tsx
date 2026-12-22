"use client";

import type { SelectHTMLAttributes } from "react";

import { Select } from "@/components/ui/input";

/** Select control that submits its enclosing GET form on change. */
export function AutoSubmitSelect(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Select
      {...props}
      onChange={(e) => {
        props.onChange?.(e);
        e.currentTarget.form?.requestSubmit();
      }}
    />
  );
}
