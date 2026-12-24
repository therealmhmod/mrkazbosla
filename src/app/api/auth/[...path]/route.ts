import { handleDemoAuthRequest } from "@/demo/runtime-bridge";
import { getAuth } from "@/lib/auth/server";
import { getBindings } from "@/lib/cloudflare";
import { assertDemoModeSafe, isDemoMode } from "@/lib/demo-mode";

// Delegating wrappers keep getAuth() lazy (see lib/auth/server.ts).
type RouteContext = { params: Promise<{ path: string[] }> };

async function dispatch(
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH",
  request: Request,
  context: RouteContext,
) {
  if (isDemoMode()) {
    assertDemoModeSafe(getBindings());
    const { path } = await context.params;
    return handleDemoAuthRequest(request, path);
  }
  return getAuth().handler()[method](request, context);
}

export async function GET(request: Request, context: RouteContext) {
  return dispatch("GET", request, context);
}

export async function POST(request: Request, context: RouteContext) {
  return dispatch("POST", request, context);
}

export async function PUT(request: Request, context: RouteContext) {
  return dispatch("PUT", request, context);
}

export async function DELETE(request: Request, context: RouteContext) {
  return dispatch("DELETE", request, context);
}

export async function PATCH(request: Request, context: RouteContext) {
  return dispatch("PATCH", request, context);
}
