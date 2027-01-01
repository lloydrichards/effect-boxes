import { readFileSync } from "node:fs";
import { fixtureKind } from "./boundaries.mjs";
import { ruleName } from "./scan.mjs";

export function area(path) {
  const fixture = fixtureKind(path);
  if (fixture) return fixture;
  if (path.startsWith("packages/effect-boxes-ui/src/")) return "ui";
  if (path.startsWith("packages/effect-boxes/src/")) return "core";
  if (path.startsWith("packages/effect-boxes-storybook/src/"))
    return "storybook";
  if (path.startsWith("apps/docs/") && !path.includes("/scripts/"))
    return "docs";
  if (path.startsWith("apps/swiss-rail/")) return "app";
  if (path.startsWith("apps/scratchpad/") && !path.endsWith("/benchmark.ts"))
    return "app";
  return "tools";
}

export function enforced(coverage, issue) {
  // Swiss Rail is a standalone example. Its source and tests use the full preset.
  if (issue.filename.startsWith("apps/swiss-rail/")) return true;
  const scope = coverage[ruleName(issue)];
  return (
    scope === undefined ||
    (Array.isArray(scope) && scope.includes(area(issue.filename)))
  );
}

// Use the source rather than the line number so moving an unchanged statement
// within its file keeps the match. A repeated violation consumes a separate entry.
export function evidence(bytes, { offset, length }) {
  const start = offset ? bytes.lastIndexOf(10, offset - 1) + 1 : 0;
  const end = bytes.indexOf(10, offset + length);
  return bytes
    .subarray(start, end < 0 ? undefined : end)
    .toString()
    .trim();
}

export function identify(issues) {
  const sources = new Map();
  return issues.map((issue) => {
    const file = issue.filename;
    if (!sources.has(file)) sources.set(file, readFileSync(file));
    const { line, column } = issue.labels[0].span;
    const text = evidence(sources.get(file), issue.labels[0].span);
    return {
      key: JSON.stringify([file, ruleName(issue), text]),
      message: `${file}:${line}:${column} ${ruleName(issue)} ${issue.message}`,
    };
  });
}

export function difference(previous, current) {
  const counts = new Map();
  for (const key of previous) counts.set(key, (counts.get(key) ?? 0) + 1);
  const added = [];
  for (const { key, message } of current) {
    const count = counts.get(key) ?? 0;
    if (count === 0) added.push(message);
    else counts.set(key, count - 1);
  }
  const removed = [...counts].flatMap(([key, count]) => Array(count).fill(key));
  return { added, removed };
}

export function serialize(keys) {
  return keys.length === 0
    ? "[]\n"
    : "[\n  " + [...keys].sort().join(",\n  ") + "\n]\n";
}

export function verifyCoverage(coverage) {
  for (const [name, rule] of Object.entries(coverage)) {
    if (
      rule !== "audit" &&
      (!Array.isArray(rule) ||
        !rule.length ||
        rule.some(
          (entry) =>
            ![
              "core",
              "ui",
              "storybook",
              "test",
              "tools",
              "consumer",
              "docs",
              "app",
            ].includes(entry)
        ))
    ) {
      throw new Error("Invalid rule coverage for " + name);
    }
  }
}

export function policyChanges(previous, current) {
  const errors = [];
  for (const [rule, next] of Object.entries(current.coverage)) {
    const before = previous.coverage[rule];
    if (before === "audit") continue;
    // New JavaScript rules can start in audit mode. Bundled rules may already
    // be active through categories or inherited presets.
    if (
      !(rule in previous.config.rules) &&
      rule in current.config.rules &&
      current.config.jsPlugins.some(({ name }) => rule.startsWith(name + "/"))
    )
      continue;
    if (
      before === undefined ||
      next === "audit" ||
      before.some((area) => !next.includes(area))
    ) {
      errors.push("Reduced enforcement for " + rule);
    }
  }
  const incoming = current.baseline.map((key) => ({
    key,
    message: "New baseline entry: " + key,
  }));
  errors.push(...difference(previous.baseline, incoming).added);
  if (
    JSON.stringify(current.config.extends) !==
    JSON.stringify(previous.config.extends)
  )
    errors.push("Review changed preset order");
  for (const section of [
    "categories",
    "options",
    "plugins",
    "jsPlugins",
    "rules",
  ]) {
    for (const [key, value] of Object.entries(previous.config[section])) {
      // A custom rule may be retired only if it never blocked this base.
      if (
        section === "rules" &&
        previous.coverage[key] === "audit" &&
        previous.config.jsPlugins.some(({ name }) =>
          key.startsWith(name + "/")
        ) &&
        !(key in current.config.rules) &&
        !(key in current.coverage)
      )
        continue;
      if (
        JSON.stringify(value) !== JSON.stringify(current.config[section]?.[key])
      ) {
        errors.push(`Review changed rule or setting ${section}.${key}`);
      }
    }
  }
  for (const section of ["ignorePatterns", "overrides"]) {
    if (
      JSON.stringify(current.config[section]) !==
      JSON.stringify(previous.config[section])
    )
      errors.push("Unexpected change to " + section);
  }
  for (const section of ["rules", "categories"]) {
    for (const [key, value] of Object.entries(current.config[section])) {
      if (
        !(key in previous.config[section]) &&
        ["off", "allow", 0].includes(Array.isArray(value) ? value[0] : value)
      ) {
        errors.push("Disabled rule " + key);
      }
    }
  }
  return errors;
}
