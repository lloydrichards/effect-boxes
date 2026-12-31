#!/bin/sh
# Run from the UI package after building core. Keep module resolution outside the workspace.
set -eu
bun run build
consumer=$(mktemp -d)
trap 'rm -rf "$consumer"' EXIT
npm pack --silent --pack-destination "$consumer"
cp compatibility/*.ts "$consumer"
compiler="$(cd ../.. && pwd)/node_modules/.bin/tsc"
cd "$consumer"
printf '%s\n' '{"private":true,"type":"module"}' > package.json
npm install --ignore-scripts --no-fund --no-audit ./*.tgz effect@4.2.2 effect-boxes@0.18.2
node --input-type=module <<'JS'
import { existsSync, readdirSync } from "node:fs";
const files = readdirSync("node_modules/@effect-boxes/ui", { recursive: true });
for (const name of ["dist/index.js", "dist/testing.js", "dist/index.d.ts", "dist/testing.d.ts", "README.md", "LICENSE"]) {
  if (!files.includes(name)) throw new Error("Missing " + name);
}
for (const path of ["react", "storybook", "@effect/platform-bun", "@effect/platform-node"]) {
  if (existsSync("node_modules/" + path)) {
    throw new Error("Unexpected dependency " + path);
  }
}
for (const file of files) {
  if (!/^(dist(\/.*)?|README\.md|LICENSE|package\.json)$/.test(file)) throw new Error(file);
}
JS
set -- --strict --exactOptionalPropertyTypes --module NodeNext --target ES2022
"$compiler" "$@" --declaration --emitDeclarationOnly --outDir declarations helpers.ts
# Resolve ./helpers.js against the emitted declarations alone.
cp downstream.ts declarations/
"$compiler" "$@" --noEmit declarations/downstream.ts
"$compiler" "$@" consumer.ts
node consumer.js
bun consumer.js
