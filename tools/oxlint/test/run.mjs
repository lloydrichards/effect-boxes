import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { checkServiceKeys } from "../anti-slop/service-keys.mjs";
import { ruleName, scan } from "../scan.mjs";
import cases from "./cases.json" with { type: "json" };

const root = resolve(import.meta.dir, "../../..");
const jsPlugins = [];
const rules = [];

for (const dir of [
  "",
  "effect",
  "vendor/ai-guard",
  "vendor/effect-oxlint",
  "vendor/enfect",
  "vendor/landmines",
]) {
  const specifier = join(import.meta.dir, "../anti-slop", dir, "index.ts");
  const { default: plugin } = await import(specifier);
  const { name } = plugin.meta;
  jsPlugins.push({ name, specifier });
  for (const rule of Object.keys(plugin.rules)) rules.push(name + "/" + rule);
}

assert.deepEqual(
  Object.keys(cases).sort(),
  rules.sort(),
  "Every exported rule needs fixtures"
);

// Select one rule per directory. A diagnostic from another rule cannot satisfy
// the rejection check. One invocation covers all fixtures, including valid ones.
const directory = mkdtempSync(join(tmpdir(), "boxes-oxlint-"));
try {
  writeFileSync(
    join(directory, "package.json"),
    JSON.stringify({
      dependencies: { effect: "*" },
      devDependencies: { "@oxlint/plugins": "*" },
    })
  );
  const module = (file, source) => {
    const filename = join(directory, file);
    writeFileSync(filename, source);
    return filename;
  };
  // The installed runner can emit diagnostics without a rule code.
  const stale = module(
    "stale.ts",
    "// oxlint-disable-next-line typescript/no-explicit-any -- already fixed\nexport const n = 3;"
  );
  assert.throws(
    () => scan([stale]).diagnostics.map(ruleName),
    /stale\.ts:1:\d+.*Unused oxlint-disable/
  );

  const terminal = module(
    "terminal.ts",
    `
    import { Context as C } from "effect"
    export class Terminal extends C.Service<Terminal>()("boxes/Terminal") {}
  `
  );
  const unrelated = module(
    "unrelated.ts",
    `
    import type { Context } from "effect"
    import { Service as Other } from "other"
    const other = Other("boxes/Terminal")
    const nested = Context => Context.Service()("boxes/Terminal")
    type Host = Context.Service<unknown>
  `
  );
  const reused = module(
    "reused.ts",
    `
    import * as E from "effect"
    const { Service: define } = E.Context
    const make = define<Host>()
    export class Host extends make("boxes/Terminal") {}
  `
  );
  const badKey = module(
    "bad-key.ts",
    `
    import { Reference as ref } from "effect/Context"
    const empty = ref(" ")
    const variable = ref(serviceName)
  `
  );
  assert.deepEqual(checkServiceKeys([terminal, unrelated]), []);
  assert.deepEqual(checkServiceKeys([terminal, reused]), [
    reused +
      ':5: Duplicate Context key "boxes/Terminal" first declared at ' +
      terminal +
      ":3",
  ]);
  assert.deepEqual(checkServiceKeys([badKey]), [
    badKey + ":3: Give the service a nonempty literal Context key.",
    badKey + ":4: Give the service a nonempty literal Context key.",
  ]);

  const overrides = [];
  const expected = new Map();

  const policies = new Map([
    ["anti-slop/no-runtime-typeof", ["error", { allowInTypeGuards: true }]],
    [
      "anti-slop-effect/require-service-make-layer",
      ["error", { tagOnlyImports: ["../internal/renderer.js#Renderer"] }],
    ],
    [
      "enfect/effect-run-in-body",
      [
        "error",
        {
          operations: [
            "runPromise(main)",
            "useEffect:runSync",
            "useEffect:runFork",
            "useEffect.cleanup:runFork",
          ],
        },
      ],
    ],
  ]);

  for (const [rule, { valid, invalid }] of Object.entries(cases)) {
    assert(
      valid.length > 0 && invalid.length > 0,
      rule + " needs both outcomes"
    );
    const dir = "src/" + rule;
    mkdirSync(join(directory, dir), { recursive: true });
    const severity = policies.get(rule) ?? "error";
    overrides.push({ files: [dir + "/**"], rules: { [rule]: severity } });
    const extension =
      rule === "ai-guard/no-assertionless-test" ||
      rule === "ai-guard/no-tautological-assertion"
        ? ".test.ts"
        : ".ts";
    for (const [kind, sources] of Object.entries({ valid, invalid })) {
      for (const [index, source] of sources.entries()) {
        const filename = join(dir, kind + index + extension);
        expected.set(
          filename,
          kind === "invalid" ? rule.replace("/", "(") + ")" : undefined
        );
        writeFileSync(join(directory, filename), source + "\n");
      }
    }
  }

  // Consumers of a workspace get only the package's runtime declarations.
  const workspace = "packages/library";
  for (const part of ["src/__tests__", "tests/src", "scripts"]) {
    mkdirSync(join(directory, workspace, part), { recursive: true });
  }
  module(
    join(workspace, "package.json"),
    JSON.stringify({
      name: "library",
      dependencies: { runtime: "*" },
      peerDependencies: { peer: "*" },
      optionalDependencies: { optional: "*" },
      devDependencies: { tooling: "*", "@types/missing": "*" },
    })
  );
  overrides.push({
    files: [workspace + "/**"],
    rules: {
      "ai-guard/no-undeclared-import": "error",
      "anti-slop-effect/no-test-code-in-src": "error",
    },
  });
  for (const [file, name, invalid] of [
    ["src/root-tool.ts", "@oxlint/plugins", true],
    ["src/root-dep.ts", "effect", true],
    ["src/own-tool.ts", "tooling", true],
    ["src/types-alone.ts", "missing", true],
    ["src/dep.ts", "runtime/subpath", false],
    ["src/self.ts", "library/other", false],
    ["src/peer.ts", "peer", false],
    ["src/optional.ts", "optional", false],
    ["src/near.test.ts", "@oxlint/plugins", true],
    ["tests/run.ts", "@oxlint/plugins", false],
    ["scripts/check.ts", "@oxlint/plugins", false],
  ]) {
    const filename = join(workspace, file);
    module(filename, 'import "' + name + '"');
    expected.set(
      filename,
      invalid ? "ai-guard(no-undeclared-import)" : undefined
    );
  }

  for (const file of [
    "src/near.spec.ts",
    "src/__tests__/near.ts",
    "tests/src/near.test.ts",
  ]) {
    const filename = join(workspace, file);
    module(filename, 'export { test } from "node:test"');
    expected.set(
      filename,
      file.startsWith("src/")
        ? "anti-slop-effect(no-test-code-in-src)"
        : undefined
    );
  }

  const config = { categories: { correctness: "off" }, jsPlugins, overrides };
  writeFileSync(join(directory, "oxlint.json"), JSON.stringify(config));

  const { exitCode, stdout, stderr } = Bun.spawnSync(
    [
      join(root, "node_modules/.bin/oxlint"),
      "--config",
      "oxlint.json",
      "--disable-nested-config",
      "--format",
      "json",
      "--threads=1",
      "src",
      workspace,
    ],
    { cwd: directory }
  );
  assert.equal(exitCode, 1, stderr.toString() || stdout.toString());
  const report = JSON.parse(stdout.toString());
  assert.equal(report.number_of_files, expected.size);
  const failures = [];
  const rejected = new Set();
  for (const { filename, code, message } of report.diagnostics) {
    if (!code || code !== expected.get(filename))
      failures.push(filename + " unexpected " + code + " " + message);
    rejected.add(filename);
  }
  for (const [filename, code] of expected) {
    if (code && !rejected.has(filename))
      failures.push(filename + " missing " + code);
  }
  assert.equal(failures.length, 0, failures.join("\n"));
  console.log(
    `Checked ${expected.size} fixtures for ${rules.length} custom rules.`
  );
} finally {
  rmSync(directory, { recursive: true, force: true });
}
