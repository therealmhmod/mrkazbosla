import "server-only";

import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";

import {
  appointments,
  assessmentReports,
  clientRelations,
  clientSpecialistLinks,
  clients,
  followups,
  services,
  sessions,
  specialists,
  type Db,
} from "@/db";
import { parseOptionalDateRange } from "@/lib/dates";

export type TimelineEvent = {
  eventAt: Date;
  eventType: string;
  specialistId: string | null;
  label: string;
  amount: string | null;
};

export type TimelineFilterOptions = {
  from?: string | null;
  to?: string | null;
  types?: string[] | null;
};

/**
 * Unified events from the client_timeline_events view, oldest first.
 * Date bounds are optional and interpreted in Africa/Cairo (from 00:00:00.000,
 * to 23:59:59.999) converted to UTC. If from > to, returns [] without querying.
 */
export async function getClientTimeline(
  db: Db,
  clientId: string,
  options: TimelineFilterOptions = {},
): Promise<TimelineEvent[]> {
  const range = parseOptionalDateRange(options.from, options.to);
  if (range.invalidRange) return [];

  const conditions = [sql`client_id = ${clientId}::uuid`];
  if (range.fromUtc) {
    conditions.push(sql`event_at >= ${range.fromUtc.toISOString()}::timestamptz`);
  }
  if (range.toUtc) {
    conditions.push(sql`event_at <= ${range.toUtc.toISOString()}::timestamptz`);
  }
  const types = (options.types ?? []).filter(Boolean);
  if (types.length > 0) {
    const typeParams = sql.join(
      types.map((t) => sql`${t}`),
      sql`, `,
    );
    conditions.push(sql`event_type = ANY(ARRAY[${typeParams}]::text[])`);
  }

  const whereClause = sql.join(conditions, sql` AND `);
  const rows = await db.execute(sql`
    SELECT event_at, event_type, specialist_id, label, amount
    FROM client_timeline_events
    WHERE ${whereClause}
    ORDER BY event_at ASC
  `);
  return (rows as unknown as Array<{
    event_at: string | Date;
    event_type: string;
    specialist_id: string | null;
    label: string;
    amount: string | null;
  }>).map((r) => ({
    eventAt: new Date(r.event_at),
    eventType: r.event_type,
    specialistId: r.specialist_id,
    label: r.label,
    amount: r.amount,
  }));
}

export type TimelineEventPageOptions = TimelineFilterOptions & {
  month?: string | null; // YYYY-MM (Cairo)
  specialistId?: string | null;
  generalOnly?: boolean;
  cursor?: string | null; // ISO timestamp for keyset pagination
  limit?: number;
  order?: "asc" | "desc";
};

export type TimelineEventDetail = {
  id: string;
  eventAt: string;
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

function buildTimelineConditions(clientId: string, options: TimelineEventPageOptions) {
  const range = parseOptionalDateRange(options.from, options.to);
  if (range.invalidRange) return { invalid: true as const, conditions: [] };

  const conditions = [sql`e.client_id = ${clientId}::uuid`];
  if (range.fromUtc) {
    conditions.push(sql`e.event_at >= ${range.fromUtc.toISOString()}::timestamptz`);
  }
  if (range.toUtc) {
    conditions.push(sql`e.event_at <= ${range.toUtc.toISOString()}::timestamptz`);
  }
  const types = (options.types ?? []).filter(Boolean);
  if (types.length > 0) {
    const typeParams = sql.join(
      types.map((t) => sql`${t}`),
      sql`, `,
    );
    conditions.push(sql`e.event_type = ANY(ARRAY[${typeParams}]::text[])`);
  }
  if (options.month && /^\d{4}-\d{2}$/.test(options.month)) {
    conditions.push(sql`to_char(e.event_at AT TIME ZONE 'Africa/Cairo', 'YYYY-MM') = ${options.month}`);
  }
  if (options.generalOnly) {
    conditions.push(sql`e.specialist_id IS NULL`);
  } else if (options.specialistId) {
    conditions.push(sql`e.specialist_id = ${options.specialistId}::uuid`);
  }
  if (options.cursor) {
    const cursorDate = new Date(options.cursor);
    if (!Number.isNaN(cursorDate.getTime())) {
      if (options.order === "asc") {
        conditions.push(sql`e.event_at > ${cursorDate.toISOString()}::timestamptz`);
      } else {
        conditions.push(sql`e.event_at < ${cursorDate.toISOString()}::timestamptz`);
      }
    }
  }
  return { invalid: false as const, conditions };
}

/** Paginated timeline events with specialist name and assessment fileKey. */
export async function getClientTimelineEventsPage(
  db: Db,
  clientId: string,
  options: TimelineEventPageOptions = {},
): Promise<{ events: TimelineEventDetail[]; nextCursor: string | null }> {
  const built = buildTimelineConditions(clientId, options);
  if (built.invalid) return { events: [], nextCursor: null };

  const limit = Math.min(200, Math.max(1, options.limit ?? 50));
  const whereClause = sql.join(built.conditions, sql` AND `);
  const orderSql = options.order === "asc" ? sql`ORDER BY e.event_at ASC` : sql`ORDER BY e.event_at DESC`;

  const rows = await db.execute(sql`
    SELECT
      e.event_at,
      e.event_type,
      e.specialist_id,
      sp.name AS specialist_name,
      e.label,
      e.amount,
      e.appointment_id,
      e.session_id,
      e.payment_id,
      e.followup_id,
      ar.file_key
    FROM client_timeline_events e
    LEFT JOIN specialists sp ON sp.id = e.specialist_id
    LEFT JOIN assessment_reports ar ON e.event_type = 'assessment' AND ar.session_id = e.session_id
    WHERE ${whereClause}
    ${orderSql}
    LIMIT ${limit + 1}
  `);

  const raw = rows as unknown as Array<{
    event_at: string | Date;
    event_type: string;
    specialist_id: string | null;
    specialist_name: string | null;
    label: string;
    amount: string | null;
    appointment_id: string | null;
    session_id: string | null;
    payment_id: string | null;
    followup_id: string | null;
    file_key: string | null;
  }>;

  const hasMore = raw.length > limit;
  const slice = hasMore ? raw.slice(0, limit) : raw;
  const events: TimelineEventDetail[] = slice.map((r, idx) => {
    const iso = new Date(r.event_at).toISOString();
    const ref = r.session_id ?? r.appointment_id ?? r.payment_id ?? r.followup_id ?? String(idx);
    return {
      id: `${r.event_type}-${ref}-${iso}`,
      eventAt: iso,
      eventType: r.event_type,
      specialistId: r.specialist_id,
      specialistName: r.specialist_name,
      label: r.label,
      amount: r.amount,
      appointmentId: r.appointment_id,
      sessionId: r.session_id,
      paymentId: r.payment_id,
      followupId: r.followup_id,
      fileKey: r.file_key,
    };
  });

  const nextCursor = hasMore && events.length > 0 ? events[events.length - 1]!.eventAt : null;
  return { events, nextCursor };
}

export type TimelineAggregatesResult = {
  summary: {
    attended: number;
    noShow: number;
    cancelled: number;
    assessments: number;
    payments: number;
    followups: number;
    total: number;
  };
  months: string[];
  buckets: Array<{
    laneKey: string;
    month: string;
    count: number;
    attendedCount: number;
    noShowCount: number;
    cancelledCount: number;
    assessmentCount: number;
    paymentCount: number;
    followupCount: number;
    firstDay: string;
    lastDay: string;
    previewEvents: TimelineEventDetail[];
  }>;
};

/**
 * Returns SQL-aggregated counts per (lane, Cairo YYYY-MM) plus up to 3 preview
 * events ONLY for sparse buckets (count <= 3). Keeps payload tiny for 1,500+ events.
 */
export async function getClientTimelineAggregates(
  db: Db,
  clientId: string,
  options: TimelineFilterOptions = {},
): Promise<TimelineAggregatesResult> {
  const built = buildTimelineConditions(clientId, options);
  if (built.invalid) {
    return {
      summary: { attended: 0, noShow: 0, cancelled: 0, assessments: 0, payments: 0, followups: 0, total: 0 },
      months: [],
      buckets: [],
    };
  }

  const whereClause = sql.join(built.conditions, sql` AND `);

  const [bucketRows, previewRows] = await Promise.all([
    db.execute(sql`
      SELECT
        COALESCE(e.specialist_id::text, 'general') AS lane_key,
        to_char(e.event_at AT TIME ZONE 'Africa/Cairo', 'YYYY-MM') AS month,
        COUNT(*)::int AS cnt,
        COUNT(*) FILTER (WHERE e.event_type = 'attended')::int AS attended_cnt,
        COUNT(*) FILTER (WHERE e.event_type = 'no_show')::int AS no_show_cnt,
        COUNT(*) FILTER (WHERE e.event_type = 'cancelled')::int AS cancelled_cnt,
        COUNT(*) FILTER (WHERE e.event_type = 'assessment')::int AS assessment_cnt,
        COUNT(*) FILTER (WHERE e.event_type IN ('payment', 'refund'))::int AS payment_cnt,
        COUNT(*) FILTER (WHERE e.event_type = 'followup')::int AS followup_cnt,
        MIN(to_char(e.event_at AT TIME ZONE 'Africa/Cairo', 'YYYY-MM-DD')) AS first_day,
        MAX(to_char(e.event_at AT TIME ZONE 'Africa/Cairo', 'YYYY-MM-DD')) AS last_day
      FROM client_timeline_events e
      WHERE ${whereClause}
      GROUP BY 1, 2
      ORDER BY 2 ASC, 1 ASC
    `),
    // Fetch individual preview rows ONLY for buckets with <= 3 events (window function in SQL).
    db.execute(sql`
      WITH filtered AS (
        SELECT
          e.event_at,
          e.event_type,
          e.specialist_id,
          COALESCE(e.specialist_id::text, 'general') AS lane_key,
          to_char(e.event_at AT TIME ZONE 'Africa/Cairo', 'YYYY-MM') AS month,
          e.label,
          e.amount,
          e.appointment_id,
          e.session_id,
          e.payment_id,
          e.followup_id,
          COUNT(*) OVER (
            PARTITION BY COALESCE(e.specialist_id::text, 'general'),
            to_char(e.event_at AT TIME ZONE 'Africa/Cairo', 'YYYY-MM')
          ) AS bucket_cnt
        FROM client_timeline_events e
        WHERE ${whereClause}
      )
      SELECT
        f.event_at,
        f.event_type,
        f.specialist_id,
        sp.name AS specialist_name,
        f.lane_key,
        f.month,
        f.label,
        f.amount,
        f.appointment_id,
        f.session_id,
        f.payment_id,
        f.followup_id,
        ar.file_key
      FROM filtered f
      LEFT JOIN specialists sp ON sp.id = f.specialist_id
      LEFT JOIN assessment_reports ar ON f.event_type = 'assessment' AND ar.session_id = f.session_id
      WHERE f.bucket_cnt <= 3
      ORDER BY f.event_at ASC
    `),
  ]);

  const previewMap = new Map<string, TimelineEventDetail[]>();
  for (const r of previewRows as unknown as Array<{
    event_at: string | Date;
    event_type: string;
    specialist_id: string | null;
    specialist_name: string | null;
    lane_key: string;
    month: string;
    label: string;
    amount: string | null;
    appointment_id: string | null;
    session_id: string | null;
    payment_id: string | null;
    followup_id: string | null;
    file_key: string | null;
  }>) {
    const key = `${r.lane_key}|${r.month}`;
    const list = previewMap.get(key) ?? [];
    const iso = new Date(r.event_at).toISOString();
    const ref = r.session_id ?? r.appointment_id ?? r.payment_id ?? r.followup_id ?? String(list.length);
    list.push({
      id: `${r.event_type}-${ref}-${iso}`,
      eventAt: iso,
      eventType: r.event_type,
      specialistId: r.specialist_id,
      specialistName: r.specialist_name,
      label: r.label,
      amount: r.amount,
      appointmentId: r.appointment_id,
      sessionId: r.session_id,
      paymentId: r.payment_id,
      followupId: r.followup_id,
      fileKey: r.file_key,
    });
    previewMap.set(key, list);
  }

  const monthSet = new Set<string>();
  const summary = { attended: 0, noShow: 0, cancelled: 0, assessments: 0, payments: 0, followups: 0, total: 0 };
  const buckets = (
    bucketRows as unknown as Array<{
      lane_key: string;
      month: string;
      cnt: number;
      attended_cnt: number;
      no_show_cnt: number;
      cancelled_cnt: number;
      assessment_cnt: number;
      payment_cnt: number;
      followup_cnt: number;
      first_day: string;
      last_day: string;
    }>
  ).map((b) => {
    monthSet.add(b.month);
    const count = Number(b.cnt);
    const attendedCount = Number(b.attended_cnt);
    const noShowCount = Number(b.no_show_cnt);
    const cancelledCount = Number(b.cancelled_cnt);
    const assessmentCount = Number(b.assessment_cnt);
    const paymentCount = Number(b.payment_cnt);
    const followupCount = Number(b.followup_cnt);

    summary.total += count;
    summary.attended += attendedCount;
    summary.noShow += noShowCount;
    summary.cancelled += cancelledCount;
    summary.assessments += assessmentCount;
    summary.payments += paymentCount;
    summary.followups += followupCount;

    return {
      laneKey: b.lane_key,
      month: b.month,
      count,
      attendedCount,
      noShowCount,
      cancelledCount,
      assessmentCount,
      paymentCount,
      followupCount,
      firstDay: b.first_day,
      lastDay: b.last_day,
      previewEvents: previewMap.get(`${b.lane_key}|${b.month}`) ?? [],
    };
  });

  return {
    summary,
    months: [...monthSet].sort(),
    buckets,
  };
}

export type ClientLinkRow = {
  link: typeof clientSpecialistLinks.$inferSelect;
  specialistName: string;
  specialistColor: string;
  specialty: string;
};

export async function getClientLinks(db: Db, clientId: string): Promise<ClientLinkRow[]> {
  return db
    .select({
      link: clientSpecialistLinks,
      specialistName: specialists.name,
      specialistColor: specialists.color,
      specialty: specialists.specialty,
    })
    .from(clientSpecialistLinks)
    .innerJoin(specialists, eq(clientSpecialistLinks.specialistId, specialists.id))
    .where(eq(clientSpecialistLinks.clientId, clientId))
    .orderBy(asc(clientSpecialistLinks.startedAt));
}

export async function getClientAppointments(db: Db, clientId: string, limit = 50) {
  return db
    .select({
      appointment: appointments,
      specialistName: specialists.name,
      serviceName: services.name,
    })
    .from(appointments)
    .innerJoin(specialists, eq(appointments.specialistId, specialists.id))
    .innerJoin(services, eq(appointments.serviceId, services.id))
    .where(eq(appointments.clientId, clientId))
    .orderBy(desc(appointments.startsAt))
    .limit(limit);
}

export type AssessmentWithContext = {
  report: typeof assessmentReports.$inferSelect;
  specialistName: string | null;
  attendedAt: Date;
};

export async function getClientAssessments(
  db: Db,
  clientId: string,
): Promise<AssessmentWithContext[]> {
  return db
    .select({
      report: assessmentReports,
      specialistName: specialists.name,
      attendedAt: sessions.attendedAt,
    })
    .from(assessmentReports)
    .innerJoin(sessions, eq(assessmentReports.sessionId, sessions.id))
    .leftJoin(specialists, eq(sessions.specialistId, specialists.id))
    .where(eq(assessmentReports.clientId, clientId))
    .orderBy(desc(sessions.attendedAt));
}

/** Attended sessions of a client that have no assessment report yet. */
export async function getAttendedSessionsWithoutReport(db: Db, clientId: string) {
  return db
    .select({
      session: sessions,
      serviceName: services.name,
      specialistName: specialists.name,
    })
    .from(sessions)
    .innerJoin(services, eq(sessions.serviceId, services.id))
    .leftJoin(specialists, eq(sessions.specialistId, specialists.id))
    .leftJoin(
      assessmentReports,
      eq(assessmentReports.sessionId, sessions.id),
    )
    .where(and(eq(sessions.clientId, clientId), isNull(assessmentReports.id)))
    .orderBy(desc(sessions.attendedAt))
    .limit(50);
}

export async function getClientFollowups(db: Db, clientId: string) {
  return db
    .select()
    .from(followups)
    .where(eq(followups.clientId, clientId))
    .orderBy(desc(followups.weekStart));
}

export async function getRelatedClients(db: Db, clientId: string) {
  return db
    .select({
      relationType: clientRelations.relationType,
      related: clients,
    })
    .from(clientRelations)
    .innerJoin(clients, eq(clientRelations.relatedClientId, clients.id))
    .where(eq(clientRelations.clientId, clientId));
}
