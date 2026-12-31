import { NodeRuntime, NodeTerminal } from "@effect/platform-node";
import type { BoxesHost } from "@effect-boxes/ui";
import { Effect, Terminal } from "effect";
import { isCancellation } from "./swiss-rail/cancellation";

import { runRail } from "./swiss-rail/Rail";

// Bun's Terminal delegates to the same Node implementation. Escape belongs
// to the focused pane, while Ctrl+C and Ctrl+D terminate input.
export const main: Effect.Effect<void, BoxesHost.RunError> = Effect.gen(
  function* () {
    const terminal = yield* NodeTerminal.make(
      ({ key }) => key.ctrl && (key.name === "c" || key.name === "d")
    );
    return yield* runRail().pipe(
      Effect.provideService(Terminal.Terminal, terminal)
    );
  }
).pipe(
  Effect.scoped,
  Effect.catchCauseIf(isCancellation, () => Effect.void)
);

if (import.meta.main) NodeRuntime.runMain(main);
