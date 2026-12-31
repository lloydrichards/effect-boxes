/**
 * [Install `@effect-boxes/ui`](/guides/using-effect-ui#install-the-terminal-host)
 *
 * `import { BoxesTest } from "@effect-boxes/ui/testing"`
 *
 * `BoxesTest.mount` and the named export `mount` refer to the same function.
 * Each session supplies a terminal to a [host program](/api/boxeshost) in an Effect scope.
 * [Build a ticket counter](/tutorials/ticket-counter) includes a test that drives a session.
 *
 * ## Session controls
 *
 * ### press and resize
 *
 * `press(name, modifiers?)` queues a key such as `"up"`, `"a"`, or `"enter"`.
 * The input queue holds 128 keys. A press waits for space if the queue fills.
 * Modifiers include `ctrl`, `shift`, and `meta`.
 * `resize({ columns, rows })` changes the terminal dimensions.
 * If several sizes arrive before the program reads them, it receives the latest size.
 *
 * ### nextFrame and output
 *
 * `nextFrame` waits for the next frame the host displays. Raw terminal writes
 * appear only in `output`. A key that leaves the
 * display unchanged may produce no frame. After exit, queued frames drain before
 * `nextFrame` reports `Cause.Done` or the program failure.
 *
 * `output` returns a copy of all terminal writes so far, including setup and cleanup.
 * Use short, scoped tests. A write that would exceed 4,096 writes or
 * 16,777,216 UTF-16 code units fails with a terminal `PlatformError`.
 *
 * ### endInput, join, and stop
 *
 * `endInput` closes the input queue. A running host reports `Terminal.QuitError`.
 * `join` waits for cleanup and returns the result or propagates the failure.
 * `stop` interrupts the program. Closing the enclosing scope also interrupts a running program.
 */
import {
  Array,
  type Cause,
  Effect,
  Exit,
  Fiber,
  Option,
  Queue,
  type Scope,
} from "effect";
import { badArgument } from "effect/PlatformError";
import * as Terminal from "effect/Terminal";
import { CurrentFrame } from "./internal/session.js";

/** Controls one running program. Output includes the setup and restoration writes.
 * @category models
 */
export interface Session<A, E> {
  readonly press: (
    name: string,
    modifiers?: Partial<Omit<Terminal.Key, "name">>
  ) => Effect.Effect<void>;
  readonly resize: (size: Terminal.Size) => Effect.Effect<void>;
  readonly output: Effect.Effect<ReadonlyArray<string>>;
  readonly nextFrame: Effect.Effect<string, E | Cause.Done>;
  readonly endInput: Effect.Effect<void>;
  readonly join: Effect.Effect<A, E>;
  readonly stop: Effect.Effect<void>;
}

const maxWrites = 4_096;
const maxCodeUnits = 16_777_216;
const inputCapacity = 128;

const fullCapture = () =>
  Effect.fail(
    badArgument({
      module: "Terminal",
      method: "display",
      description:
        "BoxesTest capture limit exceeded. Split the test into shorter sessions.",
    })
  );

const makeCapture = <E>() =>
  Effect.gen(function* () {
    const frames = yield* Queue.dropping<string, E | Cause.Done>(maxWrites);
    const chunks: Array<string> = [];
    let length = 0;

    const display = (text: string) =>
      Effect.flatMap(CurrentFrame, (frame) => {
        if (chunks.length >= maxWrites || length + text.length > maxCodeUnits) {
          return fullCapture();
        }

        chunks.push(text);
        length += text.length;

        // A wrapper may add its own writes before forwarding the host frame.
        if (!Option.contains(frame, text)) return Effect.void;

        return Queue.offer(frames, text).pipe(
          Effect.flatMap((accepted) => (accepted ? Effect.void : fullCapture()))
        );
      });

    return {
      display,
      frames,
      output: Effect.sync(() => chunks.slice()),
    };
  });

/**
 * Starts a program at the given terminal size. The session supplies
 * `Terminal.Terminal`. The caller supplies the scope and any remaining services.
 *
 * @example
 * ```typescript
 * import { Effect } from "effect"
 * import { BoxesTest } from "@effect-boxes/ui/testing"
 * import * as Terminal from "effect/Terminal"
 * const program = Effect.flatMap(Terminal.Terminal, terminal => terminal.columns)
 * const width = Effect.scoped(Effect.gen(function* () {
 *   const app = yield* BoxesTest.mount(program, { columns: 40, rows: 10 })
 *   return yield* app.join
 * }))
 * ```
 * @category constructors
 */
export const mount = <A, E, R>(
  self: Effect.Effect<A, E, R>,
  size: Terminal.Size
): Effect.Effect<
  Session<A, E>,
  never,
  Exclude<R, Terminal.Terminal> | Scope.Scope
> =>
  Effect.gen(function* () {
    const keys = yield* Queue.bounded<Terminal.UserInput, Cause.Done>(
      inputCapacity
    );

    const subscribers = new Set<Queue.Queue<Terminal.Size, Cause.Done>>();
    const capture = yield* makeCapture<E>();
    let current = size;

    const terminal = Terminal.make({
      columns: Effect.sync(() => current.columns),
      rows: Effect.sync(() => current.rows),
      readLine: Effect.fail(new Terminal.QuitError()),
      readInput: Effect.succeed(keys),
      size: Effect.acquireRelease(
        Effect.map(Queue.sliding<Terminal.Size, Cause.Done>(1), (queue) => {
          subscribers.add(queue);
          Queue.offerUnsafe(queue, current);

          return queue;
        }),
        (queue) =>
          Effect.sync(() => {
            subscribers.delete(queue);
            Queue.shutdownUnsafe(queue);
          })
      ),
      display: capture.display,
    });

    const fiber = yield* Effect.forkScoped(
      Effect.scoped(Effect.provideService(self, Terminal.Terminal, terminal))
    );

    // A child interrupted before its first instruction cannot run a finalizer.
    // Wake blocked producers, but let frame readers drain before seeing the exit.
    fiber.addObserver((exit) => {
      Queue.shutdownUnsafe(keys);

      if (Exit.isFailure(exit))
        Queue.failCauseUnsafe(capture.frames, exit.cause);
      else Queue.endUnsafe(capture.frames);
    });

    return {
      press: (name, modifiers = {}) =>
        Effect.asVoid(
          Queue.offer(keys, {
            input:
              Array.fromIterable(name).length === 1
                ? Option.some(name)
                : Option.none(),
            key: { name, ctrl: false, shift: false, meta: false, ...modifiers },
          })
        ),
      resize: (next) =>
        Effect.sync(() => {
          current = next;

          for (const queue of subscribers) Queue.offerUnsafe(queue, next);
        }),
      output: capture.output,
      nextFrame: Queue.take(capture.frames),
      endInput: Effect.asVoid(Queue.end(keys)),
      join: Fiber.join(fiber),
      stop: Fiber.interrupt(fiber),
    } satisfies Session<A, E>;
  });

/** Groups the headless terminal helpers.
 * @category utilities
 */
export const BoxesTest = Object.freeze({ mount });
