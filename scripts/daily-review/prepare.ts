// Resolve just the selected leaf with Bun. Updating the monorepo directly can
// also rekey unrelated transitive dependencies in the lockfile.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [directory, name, current, update] = process.argv.slice(2);
if (!directory || !name || !current || !update)
  throw new Error("Missing patch target");

const leaf = (lock: string, version: string): string => {
  const prefix = `    "${name}": ["${name}@${version}", "", {}, "sha512-`;
  const line = lock.split("\n").find((row) => row.startsWith(prefix));
  if (!line) throw new Error(`${name}@${version} is not an isolated leaf`);
  return line;
};

writeFileSync(
  join(directory, "package.json"),
  JSON.stringify({ private: true, dependencies: { [name]: update } })
);
execFileSync("bun", ["install", "--ignore-scripts", "--lockfile-only"], {
  cwd: directory,
});
const original = readFileSync("bun.lock", "utf8");
const resolved = readFileSync(join(directory, "bun.lock"), "utf8");
writeFileSync(
  "bun.lock",
  original.replace(leaf(original, current), leaf(resolved, update))
);
