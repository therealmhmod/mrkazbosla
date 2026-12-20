// Neon Function "hello" (see neon.ts). Public health endpoint only: it
// returns branch identity injected by the Functions runtime and no data.
// The Bousla app calls it server-side via functionBaseUrl("hello").
export default async function hello(): Promise<Response> {
  return Response.json(
    {
      ok: true,
      service: "hello",
      branchId: process.env.NEON_BRANCH_ID ?? null,
      checkedAt: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
