import { ar } from "@/lib/i18n/ar";

export class ActionTimeoutError extends Error {
  constructor(message: string = ar.loading.timeoutError) {
    super(message);
    this.name = "ActionTimeoutError";
  }
}

export function getActionTimeoutMs(): number {
  const raw = process.env.NEXT_PUBLIC_ACTION_TIMEOUT_MS;
  if (raw) {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed >= 300) return parsed;
  }
  return 18_000;
}

/** Race a promise against a timeout so no UI ever gets stuck on an infinite spinner. */
export async function withActionTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number = getActionTimeoutMs(),
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new ActionTimeoutError()), timeoutMs);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * Run a server action returning `{ ok: true, data } | { ok: false, error }`
 * with a built-in timeout and network-error fallback in Arabic.
 */
export async function runWithTimeout<T extends { ok: boolean; error?: string }>(
  action: () => Promise<T>,
  timeoutMs: number = getActionTimeoutMs(),
): Promise<T | { ok: false; error: string }> {
  try {
    return await withActionTimeout(action(), timeoutMs);
  } catch (err) {
    if (err instanceof ActionTimeoutError) {
      return { ok: false, error: ar.loading.timeoutError };
    }
    return { ok: false, error: ar.loading.networkError };
  }
}

/** Client fetch wrapper with AbortController timeout and optional external signal. */
export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs: number = getActionTimeoutMs(),
): Promise<Response> {
  const controller = new AbortController();
  const external = init.signal;
  const onExternalAbort = () => controller.abort();
  if (external) {
    if (external.aborted) controller.abort();
    else external.addEventListener("abort", onExternalAbort, { once: true });
  }

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (err) {
    if (timedOut) throw new ActionTimeoutError();
    throw err;
  } finally {
    clearTimeout(timer);
    if (external) external.removeEventListener("abort", onExternalAbort);
  }
}
