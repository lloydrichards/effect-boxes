import { randomUUID } from "node:crypto";
import { unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import ts from "typescript-6";
import { ruleName, scan } from "./scan.mjs";

// A fallback project can still report floating promises. Check actual project
// includes independently of the linter's logging format.
function checkProjects(files) {
  const projects = new Map();
  for (const file of files) {
    const path = resolve(file);
    const config = ts.findConfigFile(dirname(path), ts.sys.fileExists);
    if (!config) throw new Error("No TypeScript project for " + file);
    if (!projects.has(config)) {
      const project = ts.getParsedCommandLineOfConfigFile(
        config,
        {},
        {
          ...ts.sys,
          onUnRecoverableConfigFileDiagnostic(error) {
            throw new Error(
              ts.flattenDiagnosticMessageText(error.messageText, "\n")
            );
          },
        }
      );
      projects.set(
        config,
        new Set(project.fileNames.map((name) => resolve(name)))
      );
    }
    if (!projects.get(config).has(path))
      throw new Error(`${config} does not include ${file}`);
  }
}

export function scanWithCoverage(files, probe) {
  if (!probe) {
    checkProjects(files);
    return scan(files);
  }
  const id = "lint-check-" + randomUUID();
  const temporary = new Set();
  const write = (file, text) => {
    writeFileSync(file, text, { flag: "wx" });
    temporary.add(file);
    return file;
  };
  try {
    const alias = write(
      `apps/docs/app/${id}-alias.ts`,
      "export const load = () => Promise.resolve(1)\n"
    );
    // A missing import or broken path alias leaves the call untyped.
    for (const dir of new Set(files.map(dirname))) {
      const suffix =
        dir === "apps/docs" || dir === "packages/effect-boxes"
          ? ".config.ts"
          : ".ts";
      const body = dir.startsWith("apps/docs")
        ? `import { load } from "~/${id}-alias"; load()\n`
        : 'import { Effect } from "effect"; Effect.runPromise(Effect.void)\n';
      write(join(dir, id + suffix), body);
    }
    const inputs = [...files, ...temporary];
    checkProjects(inputs);
    const report = scan(inputs);
    const missed = new Set(temporary);
    missed.delete(alias);
    for (const item of report.diagnostics) {
      if (ruleName(item) === "typescript/no-floating-promises") {
        missed.delete(item.filename);
      }
    }
    if (missed.size)
      throw new Error("No type-aware coverage in " + [...missed].join(", "));
    console.log(
      `Verified ${files.length} TypeScript inputs and ${temporary.size - 1} sibling probes.`
    );
    return {
      ...report,
      diagnostics: report.diagnostics.filter(
        (item) => !temporary.has(item.filename)
      ),
    };
  } finally {
    for (const file of temporary) unlinkSync(file);
  }
}
