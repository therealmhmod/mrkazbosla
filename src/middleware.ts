import { NextResponse, type NextRequest } from "next/server";

// Edge-compatible cookie-presence check ONLY (no Node runtime, no session
// validation here). This is a UX redirect for page loads; the real check is
// requireStaff() in the (app) layout, every server action, and every route
// handler — so a forged x-middleware-subrequest header cannot bypass auth
// (CVE-2025-29927 does not apply: access never depends on middleware alone).
const SESSION_COOKIE_FRAGMENT = "session_token";

function hasSessionCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some((cookie) => cookie.name.includes(SESSION_COOKIE_FRAGMENT));
}

export function middleware(request: NextRequest) {
  // Server actions validate the session themselves and answer with a typed
  // UNAUTHENTICATED result; a redirect would corrupt that contract.
  if (request.headers.has("next-action")) return NextResponse.next();
  if (hasSessionCookie(request)) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  // Known protected app routes only. Unknown paths fall through to the
  // custom 404 (real HTTP 404 for signed-out visitors too); API routes
  // under /api enforce requireStaff() themselves and answer 401 JSON.
  matcher: [
    "/",
    "/clients/:path*",
    "/calendar/:path*",
    "/followups/:path*",
    "/specialists/:path*",
    "/services/:path*",
    "/finance/:path*",
    "/settings/:path*",
    "/audit/:path*",
  ],
};
