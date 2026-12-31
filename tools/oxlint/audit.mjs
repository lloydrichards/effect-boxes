import { boundaries } from "./boundaries.mjs";
import { prepare, ruleName, scan, sources } from "./scan.mjs";

prepare();
const files = sources();
const report = scan(files);
for (const issue of boundaries(files)) console.log(issue);
if (process.argv.includes("--details")) {
  for (const item of report.diagnostics) {
    const { line, column } = item.labels[0].span;
    console.log(
      `${item.filename}:${line}:${column} ${ruleName(item)} ${item.message}`
    );
  }
}
const counts = Object.groupBy(report.diagnostics, ruleName);
for (const rule of Object.keys(counts).sort()) {
  console.log(String(counts[rule].length).padStart(6), rule);
}
console.log(
  `${report.number_of_rules} rules, ${files.length} files, ${report.diagnostics.length} findings`
);
