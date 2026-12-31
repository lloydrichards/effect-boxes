/** @internal */
import { type Cause, Effect, Pull, Queue } from "effect";
import type { PlatformError } from "effect/PlatformError";
import type { Terminal } from "effect/Terminal";
import {
  AnsiFrameEncoderLive,
  type FrameEncodingError,
} from "effect-boxes/FrameEncoder";
import type { LayoutValidationError } from "effect-boxes/Layout";
import type { FrameResolutionError } from "effect-boxes/Renderer";
import type { Snapshot } from "../Types.js";
import { encode } from "./frame.js";

/** @internal */
export type WriteError =
  | PlatformError
  | FrameEncodingError
  | FrameResolutionError
  | LayoutValidationError;

// A blocked frame can outlive its viewport. Disable autowrap for the session
// so stale rows cannot scroll the screen before the resized frame arrives.
export const disableWrap = "\x1b[?7s\x1b[?7l";
// Enable normal wrapping first for terminals that ignore DEC mode restore.
export const restoreWrap = "\x1b[?7h\x1b[?7r";

/** @internal */
export type Writer = {
  readonly run: Effect.Effect<void, WriteError>;
  readonly offer: (snapshot: Snapshot) => boolean;
  readonly stop: () => void;
};

/** @internal */
export const makeWriter = (
  display: Terminal["display"]
): Effect.Effect<Writer> =>
  Effect.gen(function* () {
    const pending = yield* Queue.sliding<Snapshot, Cause.Done>(1);

    const paint = Effect.gen(function* () {
      const snapshot = yield* Queue.take(pending);
      const frame = yield* encode(snapshot);

      yield* display(frame);
    });

    return {
      run: paint.pipe(
        Effect.forever({ disableYield: true }),
        Pull.catchDone(() => Effect.void),
        Effect.provide(AnsiFrameEncoderLive)
      ),
      offer: (snapshot) => Queue.offerUnsafe(pending, snapshot),
      stop: () => {
        // Signal normal completion before discarding pending work. A snapshot
        // already taken belongs to the active paint and finishes before join.
        Queue.endUnsafe(pending);
        Queue.shutdownUnsafe(pending);
      },
    };
  });
