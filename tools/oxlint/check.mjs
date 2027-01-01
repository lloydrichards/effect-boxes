import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { prepare, sources } from "./scan.mjs";
import { scanWithCoverage } from "./coverage.mjs";
import { boundaries } from "./boundaries.mjs";
import {
  difference,
  enforced,
  identify,
  policyChanges,
  serialize,
  verifyCoverage,
} from "./policy.mjs";

const baselinePath = "tools/oxlint/baseline.json";
function load(base) {
  const read = (file) =>
    JSON.parse(
      base
        ? execFileSync("git", ["show", base + ":" + file], { encoding: "utf8" })
        : readFileSync(file, "utf8")
    );
  const coverage = read("tools/oxlint/coverage.json");
  verifyCoverage(coverage);
  return {
    coverage,
    config: read(".oxlintrc.json"),
    baseline: read(baselinePath).map((entry) => JSON.stringify(entry)),
  };
}

const policy = load();
const base = process.env.LINT_BASE;
if (process.env.GITHUB_EVENT_NAME === "pull_request" && !base) {
  throw new Error(
    "Set LINT_BASE to the immediate base SHA of this pull request"
  );
}
if (base) {
  if (!/^[a-f0-9]{40}$/.test(base)) throw new Error("Expected a full base SHA");
  // The first enforcement PR introduces the baseline. Every later base has it.
  const previous = execFileSync(
    "git",
    ["ls-tree", "--name-only", base, baselinePath],
    { encoding: "utf8" }
  );
  if (previous.trim()) {
    const changes = policyChanges(load(base), policy);
    if (changes.length) throw new Error(changes.join("\n"));
  }
}

prepare();
const files = sources();
const errors = boundaries(files);
const report = scanWithCoverage(files, Boolean(base));
const issues = identify(
  report.diagnostics.filter((issue) => enforced(policy.coverage, issue))
);
const { added, removed } = difference(policy.baseline, issues);
errors.push(...added);
if (removed.length && !errors.length) {
  if (process.argv.includes("--prune")) {
    writeFileSync(baselinePath, serialize(issues.map(({ key }) => key)));
    console.log(`Removed ${removed.length} resolved findings`);
  } else
    errors.push(
      `${removed.length} findings fixed. Run bun run lint:prune and commit the smaller baseline.`
    );
}
console.log(
  `${files.length} files, ${report.number_of_rules} rules, ${report.diagnostics.length - issues.length} advisory, ${issues.length} enforced findings, ${added.length} new`
);
if (errors.length) {
  for (const error of errors) console.error(error);
  process.exitCode = 1;
}
