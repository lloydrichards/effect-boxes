import {
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

const zurichTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Zurich",
  dateStyle: "short",
  timeStyle: "medium",
});

const read = (path: string) =>
  existsSync(path) ? readFileSync(path, "utf8").trim() : "";
const link = (title: string, path: string) =>
  existsSync(path) && statSync(path).size > 0 ? `[${title}](<${path}>)` : "";

const checks = (directory: string) =>
  read(join(directory, "checks"))
    .split("\n")
    .filter(Boolean)
    .map((row) => {
      const [, name] = row.split(" ");
      return name ? link(row, join(directory, `${name}.log`)) || row : row;
    })
    .join(" · ");

function runEntry(directory: string) {
  const get = (file: string) => read(join(directory, file));
  const started = Date.parse(get("started"));
  const timestamp = Number.isFinite(started)
    ? started
    : statSync(directory).birthtimeMs;
  const base = get("base").slice(0, 7);
  const status = get("status") || "Earlier run";
  const before = checks(directory);
  const after = checks(join(directory, "after"));
  const session = link("Codex session", join(directory, "session.md"));
  const files = [
    session,
    link("Review", join(directory, "review.md")),
    link("Patch", join(directory, "validated.patch")),
    link("Updates", join(directory, "updates.txt")),
    link("Run report", join(directory, "report.md")),
    link("Codex log", join(directory, "codex.log")),
  ].filter(Boolean);
  return {
    timestamp,
    text: [
      `## ${zurichTime.format(timestamp)} · ${status}`,
      [base && `\`${base}\``, get("target")].filter(Boolean).join(" · "),
      before && `**Baseline**  ${before}`,
      after && `**After change**  ${after}`,
      !session &&
        status === "Waiting for review" &&
        "Codex skipped because a patch was already pending.",
      files.join(" · "),
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}

/** @internal */
export function renderHistory(state: string): string {
  const entries = readdirSync(state, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith("run."))
    .map((entry) => runEntry(join(state, entry.name)))
    .sort((a, b) => b.timestamp - a.timestamp);
  const pending = join(state, "pending");
  return `${[
    "# effect-boxes · Daily review",
    "Home-lab · 08:00 Europe/Zurich · Newest first",
    existsSync(pending)
      ? [
          "**Pending review**",
          link("Review notes", join(pending, "review.md")),
          link("Codex session", join(pending, "session.md")),
          link("Validated patch", join(pending, "validated.patch")),
        ]
          .filter(Boolean)
          .join(" · ")
      : "No patch pending.",
    ...entries.map((entry) => entry.text),
  ].join("\n\n")}\n`;
}

if (import.meta.main) {
  const state = process.argv[2];
  if (!state) throw new Error("Missing run history directory");
  const path = join(state, "history.md");
  const temp = `${path}.${process.pid}`;
  writeFileSync(temp, renderHistory(state), { mode: 0o600 });
  renameSync(temp, path);
}
