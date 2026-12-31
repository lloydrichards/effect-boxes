import { Deferred, Effect, Fiber, String } from "effect";
import * as Box from "effect-boxes/Box";
import * as Cmd from "effect-boxes/Cmd";
import { Stack } from "effect-boxes/Layout";
import { expect, it } from "vitest";
import { makeWriter } from "../src/internal/writer.js";
import type { Content, Snapshot } from "../src/Types.js";
import { delayed } from "./delayed.js";

const snapshot = (
  revision: number,
  content: Content,
  columns = 5
): Snapshot => ({
  revision,
  content,
  size: { columns, rows: 2 },
});

it("skips superseded work during a blocked write and erases the reserved column on shrink", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const gate = yield* delayed;
      const painted = yield* Deferred.make<void>();
      const writer = yield* makeWriter((text) =>
        gate.terminal
          .display(text)
          .pipe(
            Effect.tap(() =>
              String.includes(text, "C")
                ? Deferred.succeed(painted, undefined)
                : Effect.void
            )
          )
      );
      const fiber = yield* Effect.forkChild(writer.run);
      writer.offer(snapshot(1, Box.text("abcdef\n123456"), 7));
      yield* gate.started;
      writer.offer(snapshot(2, Cmd.bell)); // Would fail if resolved.
      writer.offer(snapshot(3, Box.line("C界"), 4));
      expect(yield* gate.output).toEqual([]);
      yield* gate.release;
      yield* Deferred.await(painted);
      writer.stop();
      yield* Fiber.join(fiber);
      expect(yield* gate.output).toEqual([
        "\x1b[1;1Habcdef\x1b[K\x1b[2;1H123456\x1b[K",
        "\x1b[1;1HC界\x1b[K\x1b[2;1H   \x1b[K",
      ]);
    })
  ));

it.each([
  { rows: 1_000_001, columns: 1 },
  { rows: 1, columns: 1_000_002 },
  { rows: 1001, columns: 1001 },
  { rows: 1.5, columns: 2 },
  { rows: 1, columns: -1 },
  { rows: 1, columns: Number.NEGATIVE_INFINITY },
  { rows: 1, columns: 0.3 },
])(
  "rejects an invalid padded viewport before allocating rows at $columns by $rows",
  (size) =>
    Effect.runPromise(
      Effect.gen(function* () {
        const stack = Stack.make([], { width: 1, height: 1 });
        const writer = yield* makeWriter(() =>
          Effect.die("Unexpected display")
        );

        writer.offer({ revision: 1, content: stack, size });
        const failure = yield* Effect.flip(writer.run);

        expect(failure._tag).toBe("FrameResolutionError");
      })
    )
);
