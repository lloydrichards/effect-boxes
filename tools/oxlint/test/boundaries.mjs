import assert from "node:assert/strict";
import { checkSource } from "../boundaries.mjs";

const path = "packages/effect-boxes-ui/src/Boxes.ts";
for (const code of [
  'import "../../effect-boxes/src/Box.js"',
  'const lib = import("effect-boxes/internal/frame")',
  'export * from "@effect-boxes/storybook"',
  'import { readFile } from "node:fs"',
  'import { join } from "path"',
  "// @ts-expect-error Unsupported argument",
  "/* @ts-expect-error Wrong input */",
  "/// @ts-ignore",
  "fn(); // oxlint-disable-line typescript/no-explicit-any -- reason",
  "// oxlint-disable-next-line typescript/no-unsafe-call",
])
  assert.equal(checkSource(path, code).length, 1, code);

for (const code of [
  'import * as Box from "effect-boxes/Box"',
  'import { makeTree } from "./internal/tree.js"',
  '/** import { readFile } from "node:fs" */',
])
  assert.deepEqual(checkSource(path, code), []);
assert.deepEqual(
  checkSource(
    "packages/example/tests/API.ts",
    "// @ts-expect-error Wrong key type"
  ),
  []
);
