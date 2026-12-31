/** Run with bun apps/scratchpad/log-viewer-parity/benchmark.ts after building the packages. */
import { stripVTControlCharacters } from "node:util";
import { BunServices } from "@effect/platform-bun";
import { Data, Effect, Fiber, Option, Queue, Stream, Terminal } from "effect";
import { LogViewer as Prompt } from "../09-log-viewer";
import { type Row, LogViewer as UI } from "./List";

const warmup = 100;
const scrolls = 100;
const keyInterval = 50;
const rowInterval = 100;
const arrivals = (scrolls * keyInterval) / rowInterval;
const row = (id: number): Row => ["00:00.0", "INFO", `checkout request #${id}`];

class MissingFrame extends Data.TaggedError("MissingFrame")<{
  readonly message: string;
  readonly cause?: unknown;
}> {}

interface Frame {
  readonly first: number;
  readonly last: number;
  readonly total: number;
  readonly completed: number;
  readonly screen: string;
}

const measure = (viewer: "Prompt" | "UI", size: Terminal.Size) =>
  Effect.gen(function* () {
    const input = yield* Queue.bounded<Terminal.UserInput>(scrolls + 2);
    const sizes = yield* Queue.bounded<Terminal.Size>(1);
    const events = yield* Queue.bounded<Row>(warmup + arrivals);
    const frames = yield* Queue.bounded<Frame>(warmup + arrivals + scrolls + 2);
    let bytes = 0;
    const terminal = Terminal.make({
      columns: Effect.succeed(size.columns),
      rows: Effect.succeed(size.rows),
      size: Effect.succeed(sizes),
      readInput: Effect.succeed(input),
      readLine: Effect.fail(new Terminal.QuitError()),
      display: (text) =>
        Effect.suspend(() => {
          bytes += Buffer.byteLength(text);
          const screen = stripVTControlCharacters(text);
          const match = /Logs \[(\d+)–(\d+) \/ (\d+)\]/.exec(screen);
          if (!match) return Effect.void;

          return Effect.asVoid(
            Queue.offer(frames, {
              first: Number(match[1]),
              last: Number(match[2]),
              total: Number(match[3]),
              completed: performance.now(),
              screen,
            })
          );
        }),
    });
    const press = (name: string) =>
      Queue.offer(input, {
        key: { name, ctrl: false, shift: false, meta: false },
        input: Option.none(),
      });
    const height = size.rows - 4;
    const waitFor = (first: number, total?: number) =>
      Effect.gen(function* () {
        while (true) {
          const frame = yield* Queue.take(frames);
          if (
            frame.first === first &&
            frame.last === first + height - 1 &&
            (total === undefined || frame.total === total)
          )
            return frame;
        }
      }).pipe(
        Effect.timeout("5 seconds"),
        Effect.mapError(
          (cause) =>
            new MissingFrame({
              cause,
              message: `${viewer} ${size.columns}×${size.rows}: missing range ${first}–${first + height - 1} / ${total ?? "*"}`,
            })
        )
      );

    const app = yield* Effect.gen(function* () {
      yield* Queue.offer(sizes, size);
      return yield* viewer === "Prompt"
        ? Prompt({ title: "Logs", height, events })
        : UI({ title: "Logs", height, events: Stream.fromQueue(events) });
    }).pipe(
      Effect.provideService(Terminal.Terminal, terminal),
      Effect.forkScoped
    );
    for (let id = 1; id <= warmup; id++) yield* Queue.offer(events, row(id));
    yield* waitFor(warmup - height + 1, warmup);
    // Leave follow mode so arrivals cannot advance the expected scroll range.
    yield* press("up");
    let first = warmup - height;
    yield* waitFor(first, warmup);
    bytes = 0;

    const start = performance.now();
    const until = (ms: number) =>
      Effect.sleep(Math.max(0, start + ms - performance.now()));
    const feed = yield* Effect.forkScoped(
      Effect.gen(function* () {
        for (let id = 1; id <= arrivals; id++) {
          yield* until(id * rowInterval);
          yield* Queue.offer(events, row(warmup + id));
        }
      })
    );
    // Keep dispatch independent of paint completion. Include scheduling lag in
    // latency so a stalled event loop cannot make the remaining samples faster.
    let maxDispatchLag = 0;
    const keys = yield* Effect.forkScoped(
      Effect.gen(function* () {
        for (let i = 0; i < scrolls; i++) {
          yield* until(i * keyInterval);
          const lag = performance.now() - start - i * keyInterval;
          maxDispatchLag = Math.max(maxDispatchLag, lag);
          yield* press(i < scrolls / 2 ? "up" : "down");
        }
      })
    );
    const paints: Array<Frame> = [];
    for (let i = 0; i < scrolls; i++) {
      const previous = first;
      first += i < scrolls / 2 ? -1 : 1;
      // Ignore feed-only redraws. A skipped range is a failed trial.
      const frame = yield* Effect.gen(function* () {
        while (true) {
          const next = yield* Queue.take(frames);
          if (next.first !== previous) return next;
        }
      }).pipe(Effect.timeout("5 seconds"));
      if (frame.first !== first || frame.last !== first + height - 1)
        return yield* new MissingFrame({
          message: `${viewer} key ${i + 1}: expected range starting at ${first}, got ${frame.first}–${frame.last}`,
        });
      paints.push(frame);
    }
    yield* Fiber.join(keys);
    yield* Fiber.join(feed);
    if (paints.at(-1)?.total !== warmup + arrivals)
      yield* waitFor(first, warmup + arrivals);
    const measuredBytes = bytes;
    yield* press("return");
    const retained = yield* Fiber.join(app);
    if (retained !== warmup + arrivals)
      return yield* new MissingFrame({
        message: `Retained ${retained} entries`,
      });
    // Check visible IDs after timing so validation cannot delay later keys.
    const samples: Array<number> = [];
    for (const [i, frame] of paints.entries()) {
      const ids = Array.from(
        frame.screen.matchAll(/checkout request #(\d+)/g),
        (match) => Number(match[1])
      );
      if (
        ids.length !== height ||
        ids.some((id, row) => id !== frame.first + row)
      )
        return yield* new MissingFrame({
          message: `${viewer} key ${i + 1}: expected rows ${frame.first}–${frame.last}, got [${ids.join(", ")}]`,
        });
      samples.push(frame.completed - (start + i * keyInterval));
    }
    samples.sort((a, b) => a - b);
    const p95 = samples[Math.ceil(samples.length * 0.95) - 1];
    if (p95 === undefined)
      return yield* new MissingFrame({ message: "Missing latency samples" });
    return {
      viewer,
      size: `${size.columns}×${size.rows}`,
      p95ms: Number(p95.toFixed(2)),
      bytes: measuredBytes,
      retained,
      verifiedKeys: samples.length,
      maxDispatchLagMs: Number(maxDispatchLag.toFixed(2)),
      over100ms: samples.filter((latency) => latency >= 100).length,
    };
  }).pipe(
    Effect.scoped,
    Effect.provide(BunServices.layer),
    Effect.timeout("30 seconds")
  );

const runTrial = async (
  viewer: "Prompt" | "UI",
  size: Terminal.Size,
  trial: number
) => {
  // Each measurement has its own scope. Keep the other trials useful
  // when a slow terminal coalesces a paint during one of them.
  try {
    const result = await Effect.runPromise(measure(viewer, size));
    console.log(JSON.stringify({ trial, ...result }));
  } catch (error) {
    console.log(
      JSON.stringify({
        trial,
        viewer,
        size: `${size.columns}×${size.rows}`,
        failure: error instanceof Error ? error.message : String(error),
      })
    );
    process.exitCode = 1;
  }
};

for (const size of [
  { columns: 80, rows: 24 },
  { columns: 160, rows: 48 },
]) {
  for (let trial = 1; trial <= 3; trial++) {
    for (const viewer of ["Prompt", "UI"] satisfies Array<"Prompt" | "UI">) {
      await runTrial(viewer, size, trial);
    }
  }
}
