import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

export function sources() {
  const list = (...args) =>
    execFileSync("git", ["ls-files", "-z", ...args], {
      encoding: "utf8",
    }).split("\0");
  const tracked = list("--cached");
  const added = list("--others", "--exclude-standard").filter(
    (file) => !/^packages\/[^/]+\/\.docgen-[^/]+\//.test(file)
  );
  return [...new Set([...tracked, ...added])]
    .filter(
      (name) =>
        /\.[cm]?tsx?$/.test(name) &&
        !name.startsWith("tools/oxlint/anti-slop/") &&
        existsSync(name)
    )
    .sort();
}

// Resolve imports through the same package exports consumers use. A previous
// build may have left stale declarations, especially after switching branches.
export function prepare() {
  if (process.env.WORKSPACE_PREBUILT !== "1") {
    for (const name of [
      "effect-boxes",
      "effect-boxes-storybook",
      "effect-boxes-ui",
    ]) {
      const path = "packages/" + name;
      if (existsSync(path + "/package.json")) {
        execFileSync("bun", ["run", "--cwd", path, "build"], {
          stdio: "inherit",
        });
      }
    }
  }
  execFileSync(
    "bun",
    ["run", "--cwd", "apps/docs", "react-router", "typegen"],
    {
      stdio: "inherit",
    }
  );
}

export function scan(files, config = ".oxlintrc.json") {
  if (!files.length) throw new Error("No TypeScript files to lint");
  const result = spawnSync(
    "node_modules/.bin/effect-tsgo",
    [
      "oxlint",
      "--type-aware",
      "--threads=1",
      "--disable-nested-config",
      "--config",
      config,
      "--format",
      "json",
      "--",
      ...files,
    ],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
  );
  if (result.error) throw result.error;
  if (result.stderr) process.stderr.write(result.stderr);
  const report = JSON.parse(result.stdout);
  if (
    report.number_of_files !== files.length ||
    ![0, 1].includes(result.status) ||
    (result.status && !report.diagnostics.length)
  ) {
    throw new Error(
      `Oxlint exited ${result.status}, scanned ${report.number_of_files}/${files.length} files`
    );
  }
  for (const item of report.diagnostics) {
    if (
      !files.includes(item.filename) ||
      !item.labels?.[0]?.span ||
      item.code === "typescript(tsconfig-error)"
    ) {
      throw new Error(`${item.filename} ${item.code} ${item.message}`);
    }
  }
  return report;
}

export function ruleName(diagnostic) {
  if (!diagnostic.code) {
    const span = diagnostic.labels?.[0]?.span;
    const location = span ? `:${span.line}:${span.column}` : "";
    throw new Error(`${diagnostic.filename}${location} ${diagnostic.message}`);
  }
  return diagnostic.code.replace(/^([^()]+)\((.+)\)$/, "$1/$2");
}
