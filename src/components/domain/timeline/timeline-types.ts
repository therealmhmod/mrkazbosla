export type TimelineViewMode = "swimlanes" | "map" | "list";

export const TIMELINE_FILTER_TYPES = [
  "attended",
  "no_show",
  "cancelled",
  "assessment",
  "payment",
  "refund",
  "followup",
] as const;

export type TimelineEventItem = {
  id: string;
  eventAt: string; // ISO string
  eventType: string;
  specialistId: string | null;
  specialistName: string | null;
  label: string;
  amount: string | null;
  appointmentId: string | null;
  sessionId: string | null;
  paymentId: string | null;
  followupId: string | null;
  fileKey: string | null;
};

export type TimelineMonthBucket = {
  laneKey: string; // specialistId or "general"
  month: string; // YYYY-MM (Cairo)
  count: number;
  attendedCount: number;
  noShowCount: number;
  cancelledCount: number;
  assessmentCount: number;
  paymentCount: number;
  followupCount: number;
  previewEvents: TimelineEventItem[];
};

export type TimelineLane = {
  laneKey: string; // specialistId or "general"
  isGeneral: boolean;
  specialistId: string | null;
  name: string;
  specialty: string;
  color: string;
  status: "ongoing" | "ended" | "general";
  sessionsCount: number;
  totalEvents: number;
  firstDate: string | null; // YYYY-MM-DD
  lastDate: string | null; // YYYY-MM-DD
};

export type TimelineTransfer = {
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
  at: string;
};

export type TimelineSummaryStats = {
  registrationDate: string; // DD/MM/YYYY
  attended: number;
  noShow: number;
  cancelled: number;
  assessments: number;
  payments: number;
  followups: number;
  total: number;
  currentSpecialists: Array<{ id: string; name: string; color: string }>;
  balancePiasters: number;
};

export type TimelineOverviewPayload = {
  clientId: string;
  clientName: string;
  summary: TimelineSummaryStats;
  months: string[]; // YYYY-MM oldest-first
  lanes: TimelineLane[];
  buckets: TimelineMonthBucket[];
  transfers: TimelineTransfer[];
  initialListEvents: TimelineEventItem[];
  initialListNextCursor: string | null;
};
