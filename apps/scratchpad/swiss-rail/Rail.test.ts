import { stripVTControlCharacters } from "node:util";
import { BoxesTest } from "@effect-boxes/ui/testing";
import { Deferred, Duration, Effect, type Scope } from "effect";
import { expect, it } from "vitest";
import { type RailData, RailError } from "./Model";
import { runRail } from "./Rail";
import { recorded, recordedAnchor } from "./Recorded";

const mount = (data: RailData) =>
  Effect.gen(function* () {
    const app = yield* BoxesTest.mount(runRail(data), {
      columns: 96,
      rows: 28,
    });
    const frame = (text: string) =>
      Effect.gen(function* () {
        while (true) {
          const body = stripVTControlCharacters(yield* app.nextFrame);
          if (body.includes(text)) return body;
        }
      });
    return { ...app, frame };
  });
const check = <E>(test: Effect.Effect<void, E, Scope.Scope>) =>
  Effect.runPromise(
    Effect.scoped(test).pipe(Effect.timeout(Duration.millis(3500)))
  );
const live: RailData = {
  ...recorded,
  mode: "Live",
  search: (minimum) => recorded.search(minimum, recordedAnchor),
};

it("interrupts a superseded search and keeps the stale selection through retry", () =>
  check(
    Effect.gen(function* () {
      const start = yield* Deferred.make<void>();
      const stop = yield* Deferred.make<void>();
      const retry = yield* Deferred.make<void>();
      const calls: number[] = [];
      let failedOnce = false;
      const { press, frame } = yield* mount({
        ...live,
        search: (minimum, anchor) => {
          calls.push(minimum);
          if (minimum === 7)
            return Effect.gen(function* () {
              yield* Deferred.succeed(start, undefined);
              return yield* Effect.never;
            }).pipe(
              Effect.onInterrupt(() => Deferred.succeed(stop, undefined))
            );
          if (minimum === 8) {
            if (failedOnce) return Deferred.await(retry).pipe(Effect.as([]));
            failedOnce = true;
            return Effect.fail(
              new RailError({ reason: "Transport", message: "Try again" })
            );
          }
          return live.search(minimum, anchor);
        },
      });
      yield* frame("18:32");
      yield* press("right");
      yield* frame("Draft");
      yield* press("enter");
      yield* Deferred.await(start);
      yield* frame("Searching");

      yield* press("right");
      yield* Deferred.await(stop);
      yield* press("enter");
      const failed = yield* frame("Stale · Try again");
      expect(failed).toContain("18:32");
      expect(failed).toContain("›1");
      expect(failed).toContain("R Retry");
      yield* press("r");
      expect(yield* frame("Searching")).toContain("›1");
      yield* Deferred.succeed(retry, undefined);
      yield* frame("No journeys found");
      expect(calls).toEqual([6, 7, 8, 8]);
    })
  ));

it("lets Down reach the next distinct journey when the provider repeats a result", () =>
  check(
    Effect.gen(function* () {
      const [first, second] = yield* recorded.search(6, recordedAnchor);
      if (!first || !second)
        return yield* Effect.die("Missing comparison journeys");
      const app = yield* mount({
        ...live,
        search: () => Effect.succeed([first, first, second]),
      });
      const initial = yield* app.frame("›1");
      expect(initial.match(/›1/g)).toHaveLength(1);
      yield* app.press("down");
      expect(yield* app.frame("›2")).toContain("19:02");
      yield* app.press("enter");
      expect(yield* app.frame("Transfer 1 of")).toContain("19:02 → 22:40");
      yield* app.press("q");
      yield* app.join;
    })
  ));
