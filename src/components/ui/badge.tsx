import { cn } from "@/lib/utils";

// Status chips per docs/index-v3: dot + Arabic label (never color alone).
const STATUS_CLASSES: Record<string, string> = {
  attended: "bg-green-50 text-green-700 ring-green-600/20",
  done: "bg-green-50 text-green-700 ring-green-600/20",
  active: "bg-green-50 text-green-700 ring-green-600/20",
  ongoing: "bg-green-50 text-green-700 ring-green-600/20",
  scheduled: "bg-blue-50 text-blue-700 ring-blue-600/20",
  new: "bg-blue-50 text-blue-700 ring-blue-600/20",
  no_show: "bg-red-50 text-red-700 ring-red-600/20",
  noanswer: "bg-orange-50 text-orange-700 ring-orange-600/20",
  cancelled: "bg-stone-100 text-stone-600 ring-stone-500/20",
  ended: "bg-stone-100 text-stone-600 ring-stone-500/20",
  paused: "bg-stone-100 text-stone-600 ring-stone-500/20",
  postponed: "bg-stone-100 text-stone-600 ring-stone-500/20",
  pending: "bg-amber-50 text-amber-800 ring-amber-600/25",
};

export function StatusChip({ statusKey, label }: { statusKey: string; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset whitespace-nowrap",
        STATUS_CLASSES[statusKey] ?? "bg-stone-100 text-stone-600 ring-stone-500/20",
      )}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current" aria-hidden="true" />
      {label}
    </span>
  );
}
