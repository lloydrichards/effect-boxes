import assert from "node:assert/strict";
import { stripVTControlCharacters } from "node:util";
import { BoxesTest } from "@effect-boxes/ui/testing";
import { Effect, Predicate, type Terminal } from "effect";
import { runRail } from "../../scratchpad/swiss-rail/Rail";
import { recorded } from "../../scratchpad/swiss-rail/Recorded";

// The host positions each row explicitly. Keep indentation and remove the
// padding used to clear the remainder of the previous frame.
const rows = (frame: string): string[] =>
  frame
    .split(/\u001b\[\d+;1H/)
    .slice(1)
    .map((line) => stripVTControlCharacters(line).trimEnd());

// The tutorial's companion check.ts compiles and runs with only the terminal
// supplied by BoxesTest. Verify the runtime export before mounting that program.
const isCounterModule = (
  value: unknown
): value is {
  readonly tickets: Effect.Effect<unknown, unknown, Terminal.Terminal>;
} => Predicate.hasProperty(value, "tickets") && Effect.isEffect(value.tickets);

export const checkUiPreviews = async (
  counterFile: string,
  previews: { wide: unknown; compact: unknown; comparison: unknown }
): Promise<void> => {
  const counterModule: unknown = await import(counterFile);
  assert.ok(
    isCounterModule(counterModule),
    "Expected counter.ts to export a tickets Effect"
  );
  await Effect.runPromise(
    Effect.gen(function* () {
      const counter = yield* BoxesTest.mount(counterModule.tickets, {
        columns: 60,
        rows: 4,
      });
      yield* counter.nextFrame;
      yield* counter.press("up");
      yield* counter.nextFrame;
      yield* counter.press("up");
      assert.equal(
        rows(yield* counter.nextFrame)
          .join("\n")
          .trimEnd(),
        previews.wide
      );
      yield* counter.resize({ columns: 32, rows: 4 });
      assert.equal(
        rows(yield* counter.nextFrame)
          .join("\n")
          .trimEnd(),
        previews.compact
      );
      yield* counter.press("enter");
      assert.equal(yield* counter.join, 3);

      const rail = yield* BoxesTest.mount(runRail(recorded), {
        columns: 40,
        rows: 15,
      });
      const waitFor = (text: string) =>
        Effect.gen(function* () {
          while (true) {
            const lines = rows(yield* rail.nextFrame);
            if (lines.some((line) => line.includes(text))) return lines;
          }
        });
      yield* waitFor("18:32");
      yield* rail.press("p");
      yield* waitFor("Pinned");
      yield* rail.press("right");
      const lines = yield* waitFor("19:02");
      assert.equal(lines.slice(0, 8).join("\n"), previews.comparison);
    }).pipe(Effect.scoped, Effect.timeout("5 seconds"))
  );
};
