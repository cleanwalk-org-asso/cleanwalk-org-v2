// Turns coverage/coverage-summary.json (Vitest json-summary reporter) into a
// Markdown table, for the GitHub Actions job summary:
//   node scripts/coverage-summary.mjs >> "$GITHUB_STEP_SUMMARY"
import { readFileSync } from "node:fs";
import { relative } from "node:path";

const summary = JSON.parse(readFileSync("coverage/coverage-summary.json", "utf8"));
const metrics = ["statements", "branches", "functions", "lines"];
const pct = (entry, metric) => `${entry[metric].pct.toFixed(1)} %`;
const row = (name, entry) => `| ${name} | ${metrics.map((m) => pct(entry, m)).join(" | ")} |`;

const files = Object.entries(summary)
  .filter(([key]) => key !== "total")
  .map(([path, entry]) => [relative(process.cwd(), path), entry])
  .sort(([, a], [, b]) => a.lines.pct - b.lines.pct);

console.log("### API test coverage\n");
console.log("| | Statements | Branches | Functions | Lines |");
console.log("|---|---|---|---|---|");
console.log(row("**Total**", summary.total));
console.log("\n<details><summary>By file (least covered first)</summary>\n");
console.log("| File | Statements | Branches | Functions | Lines |");
console.log("|---|---|---|---|---|");
for (const [name, entry] of files) console.log(row(`\`${name}\``, entry));
console.log("\n</details>");
