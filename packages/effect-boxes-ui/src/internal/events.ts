/** @internal */
import {
  Array,
  Cause,
  Effect,
  Exit,
  Fiber,
  Option,
  Queue,
  Scope,
  Semaphore,
} from "effect";
import * as Terminal from "effect/Terminal";

/**
 * Effect UI 4.2 queues each dirty-tree flush as a microtask during dispatch.
 * Wait behind that task before looking up the next key target or deciding if a
 * resize needs a repaint. An ignored key or unchanged props schedule no commit.
 */
const afterDispatch = Effect.callback<void>((resume) => {
  void Promise.resolve().then(() => resume(Effect.void));
});

type Events = {
  readonly active: () => boolean;
  readonly key: (input: Terminal.UserInput) => void;
  readonly resize: (size: Terminal.Size) => void;
  readonly revision: () => number;
  readonly repaint: () => void;
  readonly fail: (cause: Cause.Cause<Terminal.QuitError>) => void;
};

type Dispatch = (input?: Terminal.UserInput) => Effect.Effect<void>;

// The watcher only peeks. Either reader can consume the latest size under
// the permit, so a queued key cannot overtake a resize waiting for dispatch.
const makeDispatch = (
  sizes: Queue.Dequeue<Terminal.Size, Cause.Done>,
  events: Events
): Effect.Effect<Dispatch> =>
  Effect.map(
    Semaphore.make(1),
    (lock) => (input) =>
      lock.withPermit(
        Effect.gen(function* () {
          while (events.active()) {
            // Check again after each flush. The final check and key lookup
            // must run in the same synchronous turn.
            const next = Queue.takeUnsafe(sizes);

            if (!next || Exit.isFailure(next)) break;

            const revision = events.revision();
            events.resize(next.value);
            yield* afterDispatch;

            if (events.active() && events.revision() === revision) {
              events.repaint();
            }
          }

          if (input && events.active()) {
            events.key(input);
            yield* afterDispatch;
          }
        })
      )
  );

const readKeys = (
  terminal: Terminal.Terminal,
  events: Events,
  dispatch: Dispatch
) =>
  Effect.gen(function* () {
    const input = yield* terminal.readInput;

    while (events.active()) {
      const next = yield* Effect.option(Queue.take(input));

      if (!events.active()) return;
      if (
        Option.isNone(next) ||
        (next.value.key.ctrl && next.value.key.name === "c")
      ) {
        return yield* new Terminal.QuitError();
      }

      yield* dispatch(next.value);
    }
  });

const watchSize = (
  sizes: Queue.Dequeue<Terminal.Size, Cause.Done>,
  events: Events,
  dispatch: Dispatch
) =>
  Effect.gen(function* () {
    while (events.active()) {
      const next = yield* Effect.option(Queue.peek(sizes));

      if (!events.active() || Option.isNone(next)) return;

      yield* dispatch();
    }
  });

const stopReader = (fiber: Fiber.Fiber<void>) =>
  Effect.gen(function* () {
    yield* Fiber.interrupt(fiber);
    const exit = yield* Fiber.await(fiber);

    if (Exit.isSuccess(exit)) return;

    // Exclude the expected interruption but retain failures in acquisition cancelers.
    const defects = Array.filter(exit.cause.reasons, Cause.isDieReason);

    if (defects.length > 0)
      return yield* Effect.failCause(Cause.fromReasons<never>(defects));
  });

const startReader = (
  read: Effect.Effect<void, Terminal.QuitError>,
  events: Events
) =>
  Effect.acquireRelease(
    Effect.forkChild(
      read.pipe(
        Effect.catchCause((cause) => Effect.sync(() => events.fail(cause)))
      ),
      { uninterruptible: false }
    ),
    stopReader
  );

/** @internal */
export const listen = (
  terminal: Terminal.Terminal,
  sizes: Queue.Dequeue<Terminal.Size, Cause.Done>,
  events: Events
): Effect.Effect<void, never, Scope.Scope> =>
  Effect.gen(function* () {
    // Register the input scope first. Its resources must outlive the reader
    // even if a display failure interrupts readInput during acquisition.
    const inputScope = yield* Scope.fork(yield* Effect.scope);
    const dispatch = yield* makeDispatch(sizes, events);

    yield* startReader(
      Scope.provide(readKeys(terminal, events, dispatch), inputScope),
      events
    );
    yield* startReader(watchSize(sizes, events, dispatch), events);
  });
