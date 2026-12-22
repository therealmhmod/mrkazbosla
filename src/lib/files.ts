import "server-only";

import { randomUUID } from "node:crypto";

import { getFilesBucket } from "@/lib/cloudflare";
import type { DetectedFile } from "@/lib/file-validation";

/**
 * Private file storage for assessment reports.
 * Production: Cloudflare R2 `FILES` binding (never public).
 * Local Node dev (no binding): gitignored `.local-files/` directory.
 * Keys are always server-generated (`assessments/<uuid>.<ext>`).
 */

const LOCAL_DIR = ".local-files";

async function localBaseDir(): Promise<string> {
  const { join } = await import("node:path");
  return join(process.cwd(), LOCAL_DIR);
}

export async function putFile(
  bytes: Uint8Array,
  detected: DetectedFile,
): Promise<{ key: string }> {
  const key = `assessments/${randomUUID()}.${detected.ext}`;
  const bucket = getFilesBucket();
  if (bucket) {
    await bucket.put(key, bytes);
    return { key };
  }
  const { mkdir, writeFile } = await import("node:fs/promises");
  const { dirname, join } = await import("node:path");
  const base = await localBaseDir();
  const target = join(base, key);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, bytes);
  return { key };
}

export async function getFileBytes(key: string): Promise<Uint8Array | null> {
  const bucket = getFilesBucket();
  if (bucket) {
    const object = await bucket.get(key);
    if (!object) return null;
    return new Uint8Array(await object.arrayBuffer());
  }
  try {
    const { readFile } = await import("node:fs/promises");
    const { join, resolve } = await import("node:path");
    const base = resolve(await localBaseDir());
    const target = resolve(join(base, key));
    if (!target.startsWith(base)) return null;
    return new Uint8Array(await readFile(target));
  } catch {
    return null;
  }
}
