/** Full-screen terminal sessions for Effect UI. */
import { Data, Effect, type Option } from "effect";
import type * as Terminal from "effect/Terminal";
import { type Component, Renderer } from "effect/ui";
import * as Boxes from "./Boxes.js";
import { runSession } from "./internal/session.js";
import { makeTree } from "./internal/tree.js";
import type { WriteError } from "./internal/writer.js";

/**
 * Reports a root component failure or an invalid layout tree.
 * The `cause` field carries the original failure.
 *
 * @example
 * ```typescript
 * import { BoxesHost } from "@effect-boxes/ui"
 * const cause = new Error("Invalid layout")
 * const failure = new BoxesHost.HostError({ cause })
 * ```
 *
 * @category models
 */
export class HostError extends Data.TaggedError("HostError")<{
  readonly cause: unknown;
}> {}

/**
 * Describes session failures. Ctrl+C and closed input produce `Terminal.QuitError`.
 * `WriteError` covers platform errors, invalid layouts, frame resolution, and encoding.
 * An unsupported annotation produces `Renderer.FrameResolutionError`.
 * @category models
 */
export type RunError = HostError | Terminal.QuitError | WriteError;

/**
 * Runs a standard or typed root component and returns its first accepted result.
 * The returned Effect requires `Terminal.Terminal` and the component's services.
 * The host supplies `Boxes.Host` and the Effect UI renderer.
 *
 * @example
 * ```typescript
 * import { Boxes, BoxesHost } from "@effect-boxes/ui"
 * import { Option, Schema } from "effect"
 * import { UiSchema } from "effect/ui"
 * const Msg = UiSchema.TaggedEnum({ Done: {} })
 * const App = Boxes.component({
 *   name: "App", model: Schema.Struct({}), message: Msg, events: Msg
 * }).make({
 *   init: () => ({}),
 *   update: { Done: ($) => $.emit(Msg.Done()) },
 *   view: (h) => h.row.on("key", Msg.Done()).children("Press a key")
 * })
 * const program = BoxesHost.run(App, () => ({}), () => Option.some("done"))
 * ```
 * @category utilities
 */
export const run = <Name extends string, Props, Model, Msg, Events, R, A>(
  self: Component.Members<
    Name,
    Props,
    Model,
    Msg,
    Events,
    R,
    Boxes.Elements | Boxes.TypedElements,
    unknown
  >,
  props: (size: Terminal.Size) => Props,
  onEmit: (event: Events) => Option.Option<A>
): Effect.Effect<A, RunError, R | Terminal.Terminal> =>
  runSession<A, HostError, R>(({ initial, commit, fail, emit }) =>
    Effect.gen(function* () {
      const onFailure = (cause: unknown) => fail(new HostError({ cause }));
      const tree = makeTree(commit, onFailure);
      const root = yield* Renderer.mount(
        self,
        Effect.succeed(props(initial)),
        tree.container,
        {
          fallback(failure, h) {
            onFailure(failure.cause);
            return h.row;
          },
          onEmit: (event) => emit(() => onEmit(event)),
        }
      ).pipe(
        Effect.provide(Renderer.layer(tree.host)),
        Effect.provideService(Boxes.Host, {})
      );

      return {
        key: tree.key,
        resize: (size) => root.setProps(props(size)),
      };
    })
  );
