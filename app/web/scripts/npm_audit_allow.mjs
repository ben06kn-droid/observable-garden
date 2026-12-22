// npm audit at --audit-level=high, with a dated allowlist (npm audit has no per-advisory ignore).
// Fails on any high or critical advisory that is not listed below. Each entry: the advisory, the date it was
// allowed, and the condition for removing it.
import { execFileSync } from "node:child_process";

const ALLOW = {
  // Added 2026-12-22: vite 8.3.x dev-server advisory. The site is built with vite and served as static files; the
  // dev server is never exposed. The fix (vite 8.4.5) is outside package.json's range. Remove after upgrading vite.
  "GHSA-p4f5-76q4-ffq7": "2026-12-22",
  // Added 2026-12-22: ws 8.22.0, which comes in only through the pyodide npm package (a devDependency) and is
  // Node-only; the browser site never loads it. Remove after upgrading ws (or pyodide).
  "GHSA-37g9-w4hg-h9qr": "2026-12-22",
};
const LEVELS = new Set(["high", "critical"]);

let out;
try {
  out = execFileSync("npm", ["audit", "--json"], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
} catch (e) {
  out = e.stdout;                                   // npm audit exits non-zero when it finds anything
}
const report = JSON.parse(out);
const vulns = report.vulnerabilities || {};

function advisories(name, seen = new Set()) {
  if (seen.has(name) || !vulns[name]) return [];
  seen.add(name);
  return vulns[name].via.flatMap((v) => (typeof v === "string" ? advisories(v, seen)
    : [{ id: (v.url || "").split("/").pop(), severity: v.severity, title: v.title, pkg: v.name }]));
}

const bad = [];
const allowed = [];
for (const [name, v] of Object.entries(vulns)) {
  if (!LEVELS.has(v.severity)) continue;
  for (const a of advisories(name)) {
    if (!LEVELS.has(a.severity)) continue;
    (ALLOW[a.id] ? allowed : bad).push(`${a.pkg} ${a.severity} ${a.id} ${a.title}`);
  }
}
for (const a of new Set(allowed)) console.log(`allowed (dated exception): ${a}`);
if (bad.length) {
  for (const b of new Set(bad)) console.error(`NOT ALLOWED: ${b}`);
  process.exit(1);
}
console.log("npm audit: no high or critical advisory outside the dated allowlist");
