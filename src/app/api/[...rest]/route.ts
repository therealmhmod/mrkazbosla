/**
 * Catch-all for unknown API paths: JSON 404 (never an HTML stack page).
 * Specific routes (auth, files) take precedence over this segment.
 */
function notFound(): Response {
  return Response.json(
    { error: "NOT_FOUND" },
    { status: 404, headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function GET() {
  return notFound();
}

export async function POST() {
  return notFound();
}

export async function PUT() {
  return notFound();
}

export async function PATCH() {
  return notFound();
}

export async function DELETE() {
  return notFound();
}
