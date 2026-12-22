// Runs perf:db, perf:lh (bundle analysis), perf:web, and perf:load against a local prod server.
import { execSync, spawn } from "node:child_process";

async function waitReady(url, timeoutMs = 30_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status === 200) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Server not ready at ${url}`);
}

async function main() {
  execSync("npm run perf:db", { stdio: "inherit" });
  execSync("npm run perf:lh", { stdio: "inherit" });

  const srv = spawn(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "start", "--", "-p", "3110"], {
    stdio: "ignore",
    shell: process.platform === "win32",
    env: { ...process.env, NODE_ENV: "production" },
  });
  try {
    await waitReady("http://127.0.0.1:3110/login");
    execSync("npm run perf:web", { stdio: "inherit", env: { ...process.env, PERF_BASE_URL: "http://127.0.0.1:3110" } });
    execSync("npm run perf:load", { stdio: "inherit", env: { ...process.env, PERF_BASE_URL: "http://127.0.0.1:3110" } });
  } finally {
    srv.kill("SIGKILL");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
