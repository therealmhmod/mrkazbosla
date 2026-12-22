import { NextResponse } from "next/server";

import { createRequestDb } from "@/db";
import { getClientTimelineEventsPage } from "@/db/queries/timeline";
import { parseSearchParamList, parseSearchParamString } from "@/lib/dates";
import { requireStaff } from "@/lib/require-staff";
import { uuidSchema } from "@/lib/validators/core";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await requireStaff();
  if (!user) {
    return NextResponse.json(
      { error: "UNAUTHENTICATED" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json(
      { error: "INVALID_ID" },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const types = parseSearchParamList(url.searchParams.getAll("types"));
  const month = url.searchParams.get("month");
  const rawSpecialist = parseSearchParamString(url.searchParams.get("specialistId"));
  const specialistId =
    rawSpecialist && uuidSchema.safeParse(rawSpecialist).success ? rawSpecialist : null;
  const generalOnly = url.searchParams.get("general") === "1";
  const cursor = url.searchParams.get("cursor");
  const order = url.searchParams.get("order") === "asc" ? "asc" : "desc";
  const limitRaw = Number(url.searchParams.get("limit") ?? "40");
  const limit = Number.isFinite(limitRaw) ? Math.min(200, Math.max(1, limitRaw)) : 40;

  const { db, close } = createRequestDb();
  try {
    const page = await getClientTimelineEventsPage(db, id, {
      from,
      to,
      types: types.length ? types : undefined,
      month,
      specialistId,
      generalOnly,
      cursor,
      order,
      limit,
    });

    return NextResponse.json(page, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } finally {
    await close();
  }
}
