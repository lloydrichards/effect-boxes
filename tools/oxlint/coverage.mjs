import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { ruleName, sources } from "./scan.mjs";

// Require the closest workspace project for real inputs and their probes.
// A floating built-in Promise alone also fails in Oxlint's fallback program.
function project(file) {
  let directory = dirname(file);
  while (directory !== ".") {
    const config = join(directory, "tsconfig.json");
    if (existsSync(config)) return config;
    directory = dirname(directory);
  }
  throw new Error("No TypeScript project for " + file);
}

function assignments(files) {
  // The pinned type-aware runner reports project assignments on stderr.
  // Fail closed if a runner update changes this format or omits a file.
  const result = spawnSync(
    "node_modules/.bin/effect-tsgo",
    [
      "oxlint",
      "--type-aware",
      "--threads=1",
      "--disable-nested-config",
      "--config",
      ".oxlintrc.json",
      "--format",
      "json",
      "--",
      ...files,
    ],
    {
      env: { ...process.env, OXC_LOG: "debug" },
      encoding: "utf8",
      maxBuffer: 128 * 1024 * 1024,
    }
  );
  if (result.error) throw result.error;
  if (![0, 1].includes(result.status))
    throw new Error(result.stderr.slice(-2000));
  const report = JSON.parse(result.stdout);
  if (report.number_of_files !== files.length)
    throw new Error(`Scanned ${report.number_of_files}/${files.length} files`);
  const actual = new Map();
  for (const [, file, config] of result.stderr.matchAll(
    /Got tsconfig for file (.+?): (.+)$/gm
  )) {
    actual.set(
      relative(process.cwd(), file),
      config === "<none>" ? config : relative(process.cwd(), config)
    );
  }
  const mismatches = [];
  for (const file of files) {
    const expected = project(file);
    if (actual.get(file) !== expected)
      mismatches.push(
        `${file}: expected ${expected}, got ${actual.get(file) ?? "no project log"}`
      );
  }
  if (mismatches.length) throw new Error(mismatches.join("\n"));
  return report.diagnostics;
}

export function verifyCoverage(files) {
  const id = "lint-check-" + randomUUID();
  const temporary = [];
  const write = (file, text) => {
    writeFileSync(file, text, { flag: "wx" });
    temporary.push(file);
  };
  try {
    // Direct siblings preserve includes such as .storybook/*.ts and *.config.ts.
    // Import through the docs path alias so an incorrect paths map fails too.
    write(
      `apps/docs/app/${id}-alias.ts`,
      "export const load = () => Promise.resolve(1)\n"
    );
    const probes = [];
    for (const dir of new Set(files.map(dirname))) {
      const suffix =
        dir === "apps/docs" || dir === "packages/effect-boxes"
          ? ".config.ts"
          : ".ts";
      const file = join(dir, id + suffix);
      const body = dir.startsWith("apps/docs")
        ? `import { load } from "~/${id}-alias"; load()\n`
        : 'import { Effect } from "effect"; Effect.runPromise(Effect.void)\n';
      write(file, body);
      probes.push(file);
    }
    const diagnostics = assignments([...files, ...temporary]);
    const floating = new Set(
      diagnostics
        .filter((item) => ruleName(item) === "typescript/no-floating-promises")
        .map((item) => item.filename)
    );
    const missed = probes.filter((file) => !floating.has(file));
    if (missed.length)
      throw new Error("No type-aware coverage in " + missed.join(", "));
    console.log(
      `Verified ${files.length} TypeScript inputs and ${probes.length} sibling probes.`
    );
  } finally {
    for (const file of temporary) unlinkSync(file);
  }
}

if (import.meta.main) verifyCoverage(sources());
