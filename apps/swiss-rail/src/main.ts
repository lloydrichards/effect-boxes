import { NodeRuntime, NodeTerminal } from "@effect/platform-node";
import type { BoxesHost } from "@effect-boxes/ui";
import { Effect, Terminal } from "effect";
import { isCancellation } from "./cancellation";
import { runRail } from "./Rail";

// Leave Escape to the planner so it can cancel edits and return to the board.
const main: Effect.Effect<void, BoxesHost.RunError> = Effect.gen(function* () {
  const terminal = yield* NodeTerminal.make(
    ({ key }) => key.ctrl && (key.name === "c" || key.name === "d")
  );

  yield* runRail().pipe(Effect.provideService(Terminal.Terminal, terminal));
}).pipe(
  Effect.scoped,
  Effect.catchCauseIf(isCancellation, () => Effect.void)
);

NodeRuntime.runMain(main);
