// Test stub for next/headers: the real module needs a Next request context,
// which Vitest does not provide. Guard logic is injected in unit tests.
export async function cookies(): Promise<never> {
  throw new Error("cookies() is not available in Vitest");
}

export async function headers(): Promise<never> {
  throw new Error("headers() is not available in Vitest");
}
