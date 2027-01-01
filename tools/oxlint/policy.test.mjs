import assert from "node:assert/strict";
import { checkSource } from "./boundaries.mjs";
import {
  area,
  evidence,
  difference,
  enforced,
  policyChanges,
  verifyCoverage,
} from "./policy.mjs";

const entry = { key: "source/a.ts #1", message: "unexpected reuse" };
const base = {
  config: {
    plugins: ["typescript"],
    jsPlugins: [],
    rules: { rule: "error" },
    extends: [],
    options: { denyWarnings: true },
    categories: { correctness: "error" },
  },
  baseline: [entry.key],
  coverage: { scoped: ["ui"], other: "audit" },
};

assert.deepEqual(difference([entry.key], [entry, entry]).added, [
  entry.message,
]);
assert.deepEqual(
  difference([entry.key], [{ ...entry, key: "source/b.ts #1" }]).removed,
  [entry.key]
);
assert.deepEqual(
  policyChanges(base, { ...base, coverage: { other: ["core"] }, baseline: [] }),
  []
);
for (const change of [
  { baseline: [entry.key, entry.key] },
  { coverage: { scoped: ["core"] } },
  { coverage: { scoped: "audit" } },
  { coverage: { rule: "audit" } },
  { config: { ...base.config, rules: {} } },
  { config: { ...base.config, rules: { rule: "error", extra: "off" } } },
  { config: { ...base.config, ignorePatterns: ["**"] } },
  { config: { ...base.config, plugins: [] } },
  { config: { ...base.config, extends: ["weaker.json"] } },
  {
    config: {
      ...base.config,
      categories: { correctness: "error", style: "off" },
    },
  },
])
  assert.ok(policyChanges(base, { ...base, ...change }).length);
assert.throws(() => verifyCoverage({ typo: ["iu"] }), /Invalid rule coverage/);
const ui = {
  filename: "packages/effect-boxes-ui/src/Boxes.ts",
  code: "custom(rule)",
};
assert.ok(enforced({}, ui));
assert.ok(enforced({ "custom/rule": ["ui"] }, ui));
assert.ok(!enforced({ "custom/rule": ["test"] }, ui));
assert.ok(!enforced({ "custom/rule": "audit" }, ui));

for (const [filename, expected] of [
  ["apps/swiss-rail/src/Rail.ts", "app"],
  ["apps/swiss-rail/test/Rail.test.ts", "test"],
]) {
  assert.equal(area(filename), expected);
  const issue = { filename, code: "effecttsgo(prefer-effect-array)" };
  assert.ok(enforced({ "effecttsgo/prefer-effect-array": "audit" }, issue));
  assert.ok(enforced({ "effecttsgo/prefer-effect-array": ["ui"] }, issue));
}

const snippet = Buffer.from("界\n{\n  x: 1\n} as Item\n");
assert.equal(
  evidence(snippet, { offset: 4, length: 10 }),
  "{\n  x: 1\n} as Item"
);

const custom = {
  ...base.config,
  jsPlugins: [{ name: "local", specifier: "./index.ts" }],
  rules: { ...base.config.rules, "local/new": "error" },
};
const introduction = {
  ...base,
  config: custom,
  coverage: { "local/new": "audit" },
};
assert.deepEqual(policyChanges(base, introduction), []);
const retired = {
  ...base,
  config: { ...custom, rules: base.config.rules },
  coverage: {},
};
assert.deepEqual(policyChanges(introduction, retired), []);
assert.ok(
  policyChanges({ ...introduction, coverage: { "local/new": ["ui"] } }, retired)
    .length
);
assert.ok(policyChanges({ ...base, config: custom }, introduction).length);
assert.ok(
  policyChanges(base, {
    ...base,
    config: { ...base.config, overrides: [{ files: ["**"] }] },
  }).length
);

const negative =
  '// @ts-expect-error -- reject a mismatched declaration\nexport const id: number = "oops";';
for (const [filename, expected] of [
  ["packages/effect-boxes-ui/src/model.types.ts", "ui"],
  ["packages/effect-boxes/src/__tests__/model.test.ts", "core"],
  ["packages/effect-boxes-storybook/src/compatibility/model.ts", "storybook"],
  ["packages/effect-boxes-ui/tests/annotations.ts", "test"],
  ["packages/effect-boxes-ui/compatibility/consumer.ts", "consumer"],
  ["apps/docs/stories/support/renderer.types.tsx", "test"],
]) {
  assert.equal(area(filename), expected, filename);
  const production = ["ui", "core", "storybook"].includes(expected);
  assert.equal(
    checkSource(filename, negative).length,
    production ? 1 : 0,
    filename
  );
  assert.equal(
    enforced(
      { "custom/rule": ["ui", "core", "storybook"] },
      { ...ui, filename }
    ),
    production
  );
}
