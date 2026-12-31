import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { semver } from "bun";
import core from "../package.json";

const [range, destination] = process.argv.slice(2);
if (!range || !destination)
  throw new Error("Expected a core range and output directory");

// A release PR can require the new core before it exists on npm. A host
// pinned to an older release still needs to exercise that published version.
if (semver.satisfies(core.version, range)) {
  const directory = resolve(destination);
  const file = execFileSync(
    "npm",
    ["pack", "--silent", "--ignore-scripts", "--pack-destination", directory],
    {
      cwd: resolve(import.meta.dirname, ".."),
      encoding: "utf8",
    }
  );
  console.log(join(directory, file.trim()));
} else {
  console.log(`${core.name}@${range}`);
}
