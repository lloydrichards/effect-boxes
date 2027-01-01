import { readFileSync } from "node:fs";
import { join } from "node:path";

const stable = /^\d+\.\d+\.\d+$/;

/** @internal */
export function selectTarget(
  checks: string,
  updates: string,
  lock: string
): string {
  const rows = checks.trim().split("\n");
  if (rows.length !== 5 || rows.some((row) => !/^(PASS|FAIL) \S+$/.test(row))) {
    throw new Error("Incomplete validation results");
  }
  const failure = rows.find((line) => line.startsWith("FAIL "));
  if (failure) return failure;

  const candidates = updates.split("\n").flatMap((line) => {
    if (!line.startsWith("|") || line.startsWith("|-")) return [];
    const [, label, current, update, latest, workspace] = line
      .split("|")
      .map((cell) => cell.trim());
    if (label === "Package") return [];
    if (!label || !current || !update || !latest || !workspace) {
      throw new Error("Unrecognized bun outdated row");
    }
    const [name, kind] = label.split(" ");
    if (
      !name ||
      kind === "(peer)" ||
      !stable.test(current) ||
      !stable.test(update)
    )
      return [];
    if (
      !lock.includes(`    "${name}": ["${name}@${current}", "", {}, "sha512-`)
    )
      return [];
    const [major, minor, patch] = current.split(".");
    const [nextMajor, nextMinor, nextPatch] = update.split(".");
    if (
      major !== nextMajor ||
      minor !== nextMinor ||
      Number(patch) >= Number(nextPatch)
    )
      return [];
    return [{ name, current, update, workspace, dev: kind === "(dev)" }];
  });
  const target = candidates
    .filter(
      ({ name }) => candidates.filter((row) => row.name === name).length === 1
    )
    .sort((a, b) => {
      if (a.dev !== b.dev) return a.dev ? -1 : 1;
      if (a.name === b.name) return 0;
      return a.name < b.name ? -1 : 1;
    })[0];
  return target
    ? `PATCH ${target.name} ${target.current} ${target.update} ${target.workspace}`
    : "IMPROVE";
}

if (import.meta.main) {
  const directory = process.argv[2];
  if (!directory) throw new Error("Provide the measurement directory");
  const read = (file: string) => readFileSync(join(directory, file), "utf8");
  console.log(
    selectTarget(
      read("checks"),
      read("updates.txt"),
      readFileSync("bun.lock", "utf8")
    )
  );
}
