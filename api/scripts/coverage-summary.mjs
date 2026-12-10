// Turns coverage/coverage-summary.json (Vitest json-summary reporter) into a Markdown
// report, for the GitHub Actions job summary and the PR comment:
//   node scripts/coverage-summary.mjs > coverage/report.md
import { readFileSync } from "node:fs";
import { relative } from "node:path";

const summary = JSON.parse(readFileSync("coverage/coverage-summary.json", "utf8"));
const metrics = ["statements", "branches", "functions", "lines"];

// Minimums from vitest.config.ts (coverage.thresholds), e.g. "lines: 60,".
const config = readFileSync("vitest.config.ts", "utf8");
const thresholds = Object.fromEntries(
  metrics.map((m) => [m, Number(config.match(new RegExp(`\\b${m}:\\s*(\\d+(?:\\.\\d+)?)`))?.[1] ?? 0)]),
);

const pct = (entry, metric) => `${entry[metric].pct.toFixed(1)} %`;
const row = (name, entry) => `| ${name} | ${metrics.map((m) => pct(entry, m)).join(" | ")} |`;
const failing = metrics.filter((m) => summary.total[m].pct < thresholds[m]);

const files = Object.entries(summary)
  .filter(([key]) => key !== "total")
  .map(([path, entry]) => [relative(process.cwd(), path), entry])
  .sort(([, a], [, b]) => a.lines.pct - b.lines.pct);

console.log(`### ${failing.length ? "❌" : "✅"} API test coverage\n`);
console.log("| | Statements | Branches | Functions | Lines |");
console.log("|---|---|---|---|---|");
console.log(row("**Total**", summary.total));
console.log(`| Minimum | ${metrics.map((m) => `${thresholds[m]} %`).join(" | ")} |`);
if (failing.length) {
  console.log(`\nUnder the minimum: ${failing.join(", ")}. Add tests, or see \`coverage.thresholds\` in \`api/vitest.config.ts\`.`);
}
console.log("\n<details><summary>By file (least covered first)</summary>\n");
console.log("| File | Statements | Branches | Functions | Lines |");
console.log("|---|---|---|---|---|");
for (const [name, entry] of files) console.log(row(`\`${name}\``, entry));
console.log("\n</details>");
