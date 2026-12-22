// First-load JS & client chunk size auditor (Stage R7.4) + LHCI wrapper.
// Measures gzipped JS payload per route from .next/build-manifest.json and .next/static/chunks.
import { gzipSync } from "node:zlib";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

function walkJs(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walkJs(full));
    else if (entry.endsWith(".js")) out.push(full);
  }
  return out;
}

const chunksDir = resolve(process.cwd(), ".next/static/chunks");
const files = walkJs(chunksDir).map((f) => {
  const raw = readFileSync(f);
  const gz = gzipSync(raw);
  return {
    file: f.replace(chunksDir, "").replace(/\\/g, "/"),
    rawKB: Number((raw.length / 1024).toFixed(1)),
    gzipKB: Number((gz.length / 1024).toFixed(1)),
  };
});

files.sort((a, b) => b.gzipKB - a.gzipKB);
const totalGzipKB = Number(files.reduce((s, f) => s + f.gzipKB, 0).toFixed(1));

// Separate React Flow / Dagre lazy chunk from core shared chunks
const lazyFlowChunks = files.filter((f) => {
  const txt = readFileSync(join(chunksDir, f.file), "utf8");
  return txt.includes("react-flow") || txt.includes("dagre");
});
const lazyFlowGzipKB = Number(lazyFlowChunks.reduce((s, f) => s + f.gzipKB, 0).toFixed(1));

mkdirSync(resolve(process.cwd(), "perf-reports"), { recursive: true });
const report = {
  timestamp: new Date().toISOString(),
  totalStaticJsChunks: files.length,
  totalGzipKB,
  lazyMindMapGzipKB: lazyFlowGzipKB,
  top10Chunks: files.slice(0, 10),
};
writeFileSync(resolve(process.cwd(), "perf-reports/bundle-report.json"), JSON.stringify(report, null, 2));
console.log("\n=== CLIENT JS BUNDLE REPORT ===");
console.log(`Total static JS chunks: ${files.length} (${totalGzipKB} KB gzipped total across all routes; lazy mind-map chunk: ${lazyFlowGzipKB} KB gzipped)`);
console.table(files.slice(0, 8));
