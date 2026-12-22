import { execFileSync } from "node:child_process";

// Resets the Neon `perf` branch from its parent (`dev`) so benchmarks start clean.
const cmd = process.platform === "win32" ? "neon.cmd" : "neon";
console.log("Resetting Neon branch `perf` from parent `dev`...");
execFileSync(cmd, ["branches", "reset", "perf", "--parent"], {
  stdio: "inherit",
  shell: process.platform === "win32",
});
console.log("`perf` branch reset complete.");
