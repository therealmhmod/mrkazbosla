import { resetDemoRuntimeData } from "@/demo/runtime-bridge";
import { getBindings } from "@/lib/cloudflare";
import { assertDemoModeSafe, isDemoMode } from "@/lib/demo-mode";
import { requireStaff } from "@/lib/require-staff";

export const dynamic = "force-dynamic";

export async function POST() {
  if (!isDemoMode()) {
    return Response.json(
      { error: "NOT_FOUND" },
      { status: 404, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  assertDemoModeSafe(getBindings());

  const user = await requireStaff();
  if (!user) {
    return Response.json(
      { error: "UNAUTHENTICATED" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const report = await resetDemoRuntimeData();
  return Response.json(
    { ok: true, report },
    { status: 200, headers: { "Cache-Control": "private, no-store" } },
  );
}
