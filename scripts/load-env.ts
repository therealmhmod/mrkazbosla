import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/** Fill process.env from env files (first non-empty wins). Values are never printed. */
export function loadEnvFiles(files: string[]): void {
  for (const file of files) {
    try {
      const content = readFileSync(resolve(process.cwd(), file), "utf8");
      for (const line of content.split(/\r?\n/)) {
        const match = line.match(/^([^#=\s]+)=(.*)$/);
        if (match && !process.env[match[1]]) {
          process.env[match[1]] = match[2].trim().replace(/^"|"$/g, "");
        }
      }
    } catch {
      // Missing file: CI provides real environment variables instead.
    }
  }
}
