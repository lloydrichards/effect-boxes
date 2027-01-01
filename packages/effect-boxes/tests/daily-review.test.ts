import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Config, Effect } from "effect";
import { describe, expect, it } from "vitest";
import { renderHistory } from "../../../scripts/daily-review/history";
import { selectTarget } from "../../../scripts/daily-review/select";
import { sessionEntry } from "../../../scripts/daily-review/session";

const passing =
  "PASS docs:check\nPASS build\nPASS lint\nPASS test\nPASS type-check\n";
const lock = '    "tool": ["tool@1.0.1", "", {}, "sha512-test"],';
const patch = "| tool (dev) | 1.0.1 | 1.0.2 | 2.0.0 | effect-boxes |";

describe("Desktop patch alerts", () => {
  it("only queues the matching validated patch once with durable links", ({
    onTestFinished,
  }) => {
    const state = mkdtempSync(join(tmpdir(), "review-alert-"));
    onTestFinished(() => rmSync(state, { recursive: true, force: true }));
    const run = join(state, "run.example");
    const pending = join(state, "pending");
    mkdirSync(run);
    mkdirSync(pending);
    writeFileSync(
      join(state, "codex"),
      '#!/bin/bash\nprintf "%s\\n" "$@" >> "$ALERT_LOG"\n',
      { mode: 0o700 }
    );
    const log = join(state, "received");
    const path = Effect.runSync(Config.String("PATH"));
    const notify = () =>
      spawnSync(
        "bash",
        [
          join(import.meta.dirname, "../../../scripts/daily-review/notify.sh"),
          run,
        ],
        { env: { PATH: `${state}:${path}`, ALERT_LOG: log } }
      ).status;
    const id = "00000000-0000-0000-0000-000000000001";
    for (const dir of [run, pending]) {
      writeFileSync(join(dir, "base"), "abc123");
      writeFileSync(join(dir, "validated.patch"), "patch");
    }
    writeFileSync(join(run, "session.md"), "session");
    writeFileSync(join(run, "review.md"), "notes");
    writeFileSync(join(run, "target"), "IMPROVE");
    writeFileSync(join(pending, "checks"), passing);
    expect(notify()).toBe(0);
    writeFileSync(join(state, "alert-thread"), id);
    writeFileSync(join(pending, "checks"), "FAIL test");
    expect(notify()).not.toBe(0);
    writeFileSync(join(pending, "checks"), passing);
    writeFileSync(join(pending, "validated.patch"), "other patch");
    expect(notify()).not.toBe(0);
    writeFileSync(join(pending, "validated.patch"), "patch");
    expect(notify()).toBe(0);
    expect(notify()).toBe(0);
    const message = readFileSync(log, "utf8");
    expect(message.match(/^queue$/gm)).toHaveLength(1);
    expect(message).toContain(`--thread\n${id}\n--resume`);
    for (const file of ["session.md", "validated.patch", "review.md"]) {
      expect(message).toContain(join(run, file));
    }
  });
});

describe("daily review selection", () => {
  it("selects the first failure ahead of an available update", () => {
    expect(selectTarget(passing.replaceAll("PASS", "FAIL"), patch, lock)).toBe(
      "FAIL docs:check"
    );
  });

  it("chooses the in-range patch even when latest is a major", () => {
    expect(selectTarget(passing, patch, lock)).toBe(
      "PATCH tool 1.0.1 1.0.2 effect-boxes"
    );
  });

  it.each([
    patch.replace("1.0.2", "1.1.0"),
    patch.replace("1.0.2", "1.0.2-beta"),
    patch.replace("1.0.2", "1.0.1"),
    patch.replace("(dev)", "(peer)"),
    `${patch}\n${patch.replace("effect-boxes", "docs")}`,
  ])("reports but does not apply %s", (row) => {
    expect(selectTarget(passing, row, lock)).toBe("IMPROVE");
  });

  it("defers packages with a dependency graph", () => {
    expect(
      selectTarget(passing, patch, lock.replace("{}", '{ "dependencies": {} }'))
    ).toBe("IMPROVE");
  });

  it("rejects partial measurements", () => {
    expect(() => selectTarget("", patch, lock)).toThrow("Incomplete");
  });
});

describe("daily review sessions", () => {
  it("resumes the saved thread from the retained run directory", () => {
    const id = "0199a213-81c0-7800-8aa1-bbab2a035a53";
    const text = sessionEntry(
      { type: "thread.started", thread_id: id },
      "/tmp/run.1"
    );
    expect(text).toContain(
      `codex resume --sandbox read-only --cd '/tmp/run.1' ${id}`
    );
  });

  it("shows command results without copying raw output into the summary", () => {
    const text = sessionEntry(
      {
        type: "item.completed",
        item: {
          type: "command_execution",
          command: "bun run test",
          exit_code: 1,
          aggregated_output: "raw result",
        },
      },
      "/tmp/run.1"
    );
    expect(text).toContain("bun run test");
    expect(text).toContain("exit 1");
    expect(text).not.toContain("raw result");
    expect(sessionEntry({ type: "turn.started" }, "/tmp/run.1")).toBe("");
  });

  it("distinguishes skipped checks from sessions and shows failed runs first when newer", ({
    onTestFinished,
  }) => {
    const root = mkdtempSync(join(tmpdir(), "daily-review-"));
    onTestFinished(() => rmSync(root, { recursive: true, force: true }));
    const put = (path: string, value: string) =>
      writeFileSync(join(root, path), value);
    mkdirSync(join(root, "pending"));
    put("pending/validated.patch", "diff");
    mkdirSync(join(root, "run.z"));
    put("run.z/started", "2026-02-01T07:00:00Z");
    put("run.z/status", "Waiting for review");
    put("run.z/checks", passing);
    mkdirSync(join(root, "run.a/after"), { recursive: true });
    put("run.a/started", "2026-07-01T06:00:00Z");
    put("run.a/status", "Failed");
    put("run.a/session.md", "saved session");
    put("run.a/after/checks", "FAIL test");
    const history = renderHistory(root);
    expect(history).toContain("2026-07-01 08:00:00 · Failed");
    expect(history).toContain("2026-02-01 08:00:00 · Waiting for review");
    expect(history.indexOf("Failed")).toBeLessThan(
      history.indexOf("Waiting for review")
    );
    expect(history).toContain("pending/validated.patch");
    expect(history).toContain("run.a/session.md");
    expect(history).not.toContain("run.z/session.md");
    expect(history).toContain("Codex skipped");
    expect(history).toContain("FAIL test");
  });
});
