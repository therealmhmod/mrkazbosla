"use client";

import {
  ArrowLeftRight,
  Ban,
  Banknote,
  Calendar,
  CheckCircle2,
  FileText,
  Flag,
  PhoneCall,
  RotateCcw,
  XCircle,
} from "lucide-react";

import { ar } from "@/lib/i18n/ar";
import { formatMoney, parseToPiasters } from "@/lib/money";
import { cn } from "@/lib/utils";

export type EventVisualMeta = {
  color: string;
  bgClass: string;
  borderClass: string;
  textClass: string;
  shapeClass: string;
  label: string;
};

export function getEventVisual(type: string): EventVisualMeta {
  const labels = ar.timeline.types as Record<string, string>;
  const label = labels[type] ?? type;
  switch (type) {
    case "attended":
      return {
        color: "#15803D",
        bgClass: "bg-green-50",
        borderClass: "border-green-300",
        textClass: "text-green-800",
        shapeClass: "rounded-full", // Circle
        label,
      };
    case "no_show":
      return {
        color: "#B91C1C",
        bgClass: "bg-red-50",
        borderClass: "border-red-300",
        textClass: "text-red-800",
        shapeClass: "rounded-sm rotate-45", // Diamond
        label,
      };
    case "cancelled":
      return {
        color: "#57534E",
        bgClass: "bg-stone-100",
        borderClass: "border-stone-300",
        textClass: "text-stone-700",
        shapeClass: "rounded-none", // Square
        label,
      };
    case "assessment":
      return {
        color: "#B45309",
        bgClass: "bg-amber-50",
        borderClass: "border-amber-400",
        textClass: "text-amber-900",
        shapeClass: "rounded-md", // Rounded square / badge
        label,
      };
    case "payment":
      return {
        color: "#9A7208",
        bgClass: "bg-primary-50",
        borderClass: "border-primary/40",
        textClass: "text-primary-700",
        shapeClass: "rounded-full px-1.5", // Pill
        label,
      };
    case "refund":
      return {
        color: "#9F1239",
        bgClass: "bg-rose-50",
        borderClass: "border-rose-300",
        textClass: "text-rose-800",
        shapeClass: "rounded-full px-1.5", // Pill
        label,
      };
    case "followup":
      return {
        color: "#1D4ED8",
        bgClass: "bg-blue-50",
        borderClass: "border-blue-300",
        textClass: "text-blue-800",
        shapeClass: "rounded-tr-xl rounded-bl-xl rounded-tl-sm rounded-br-sm", // Leaf / callout
        label,
      };
    case "transfer":
      return {
        color: "#D97706",
        bgClass: "bg-amber-50",
        borderClass: "border-amber-400 border-dashed",
        textClass: "text-amber-800",
        shapeClass: "rounded-lg",
        label,
      };
    case "registration":
      return {
        color: "#44403C",
        bgClass: "bg-stone-100",
        borderClass: "border-stone-400",
        textClass: "text-stone-800",
        shapeClass: "rounded-lg",
        label,
      };
    default:
      return {
        color: "#1D4ED8",
        bgClass: "bg-slate-50",
        borderClass: "border-slate-300",
        textClass: "text-slate-700",
        shapeClass: "rounded-md",
        label,
      };
  }
}

export function EventTypeIcon({ type, className = "w-3.5 h-3.5" }: { type: string; className?: string }) {
  switch (type) {
    case "attended":
      return <CheckCircle2 className={className} aria-hidden="true" />;
    case "no_show":
      return <XCircle className={className} aria-hidden="true" />;
    case "cancelled":
      return <Ban className={className} aria-hidden="true" />;
    case "assessment":
      return <FileText className={className} aria-hidden="true" />;
    case "payment":
      return <Banknote className={className} aria-hidden="true" />;
    case "refund":
      return <RotateCcw className={className} aria-hidden="true" />;
    case "followup":
      return <PhoneCall className={className} aria-hidden="true" />;
    case "transfer":
      return <ArrowLeftRight className={className} aria-hidden="true" />;
    case "registration":
      return <Flag className={className} aria-hidden="true" />;
    default:
      return <Calendar className={className} aria-hidden="true" />;
  }
}

/** Small icon+shape+color glyph (no-color-alone indicator). */
export function EventShapeGlyph({ type, size = "sm" }: { type: string; size?: "sm" | "md" }) {
  const v = getEventVisual(type);
  const dim = size === "md" ? "w-7 h-7" : "w-6 h-6";
  const isDiamond = type === "no_show";
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center shrink-0 border",
        dim,
        v.bgClass,
        v.borderClass,
        v.textClass,
        v.shapeClass,
      )}
      aria-hidden="true"
    >
      <span className={isDiamond ? "-rotate-45 inline-flex" : "inline-flex"}>
        <EventTypeIcon type={type} className={size === "md" ? "w-4 h-4" : "w-3.5 h-3.5"} />
      </span>
    </span>
  );
}

export function formatTimelineEventTitle(e: {
  eventType: string;
  label: string;
  amount: string | null;
}): string {
  const v = getEventVisual(e.eventType);
  if ((e.eventType === "payment" || e.eventType === "refund") && e.label in ar.billing.kinds) {
    const kindLabel = ar.billing.kinds[e.label as keyof typeof ar.billing.kinds];
    return e.amount ? `${kindLabel} · ${formatMoney(parseToPiasters(e.amount))}` : kindLabel;
  }
  if (e.eventType === "followup" && e.label in ar.statusLabels) {
    return `${v.label} · ${ar.statusLabels[e.label as keyof typeof ar.statusLabels]}`;
  }
  if (e.label) return e.label;
  return v.label;
}

const ARABIC_MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

export function formatCairoMonthLabel(yyyyMm: string): string {
  const [y, m] = yyyyMm.split("-");
  const idx = Number(m) - 1;
  return `${ARABIC_MONTHS[idx] ?? m} ${y}`;
}

export function formatIsoDateTimeCairo(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
  return { date, time };
}
