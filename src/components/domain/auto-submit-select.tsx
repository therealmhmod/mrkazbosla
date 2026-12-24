"use client";

import type { SelectHTMLAttributes } from "react";

import { dispatchNavStart } from "@/components/domain/navigation-progress";
import { Select } from "@/components/ui/input";

/** Select control that submits its enclosing GET form on change with instant progress feedback. */
export function AutoSubmitSelect(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Select
      {...props}
      onChange={(e) => {
        props.onChange?.(e);
        dispatchNavStart();
        e.currentTarget.form?.requestSubmit();
      }}
    />
  );
}
