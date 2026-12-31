import { Deferred, Effect } from "effect";
import type * as Terminal from "effect/Terminal";
import { TestTerminal } from "effect/testing";

/** Hold only the first display so a concurrent write is immediately observable. */
export const delayed = Effect.gen(function* () {
  const base = yield* TestTerminal.make({ open: true });
  const started = yield* Deferred.make<void>();
  const release = yield* Deferred.make<void>();
  const terminal: Terminal.Terminal = {
    ...base,
    display: (text) =>
      Effect.gen(function* () {
        if (yield* Deferred.succeed(started, undefined))
          yield* Deferred.await(release);
        yield* base.display(text);
      }),
  };
  return {
    terminal,
    started: Deferred.await(started),
    release: Effect.asVoid(Deferred.succeed(release, undefined)),
    output: base.output,
  };
});
