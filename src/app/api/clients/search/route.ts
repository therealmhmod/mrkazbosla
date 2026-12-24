import { NextResponse } from "next/server";

import { createRequestDb } from "@/db";
import { listClients, searchClientsByNameOrPhone } from "@/db/queries/clients";
import { requireStaff } from "@/lib/require-staff";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await requireStaff();
  if (!user) {
    return NextResponse.json(
      { error: "UNAUTHENTICATED" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const includeArchived = url.searchParams.get("includeArchived") === "1";
  const { db, close } = createRequestDb();
  try {
    const rows = q
      ? await searchClientsByNameOrPhone(db, q, 30, { includeArchived })
      : (await listClients(db, { pageSize: 30, view: includeArchived ? "all" : "active" })).rows;

    return NextResponse.json(
      {
        clients: rows.map((c) => ({
          id: c.id,
          fullName: c.fullName,
          phone: c.phone,
          defaultDiscount: c.defaultDiscount,
          isArchived: c.archivedAt !== null,
        })),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } finally {
    await close();
  }
}
