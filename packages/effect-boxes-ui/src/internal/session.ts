/** @internal */
import {
  Context,
  Deferred,
  Effect,
  Fiber,
  Option,
  Queue,
  type Scope,
} from "effect";
import * as Terminal from "effect/Terminal";
import type { Content } from "../Types.js";
import { listen } from "./events.js";
import {
  disableWrap,
  makeWriter,
  restoreWrap,
  type WriteError,
  type Writer,
} from "./writer.js";

const enter = `\x1b[?1049h\x1b[?25l${disableWrap}\x1b[2J\x1b[H`;
const leave = `${restoreWrap}\x1b[?1049l\x1b[?25h`;

/** @internal */
export const CurrentFrame = Context.Reference<Option.Option<string>>(
  "@effect-boxes/ui/CurrentFrame",
  { defaultValue: Option.none }
);

type SessionError<E> = E | Terminal.QuitError | WriteError;

type Callbacks<A, E> = {
  readonly initial: Terminal.Size;
  readonly commit: (content: Content) => void;
  readonly fail: (error: E) => void;
  readonly emit: (result: () => Option.Option<A>) => void;
};

type Root = {
  readonly key: (input: Terminal.UserInput) => void;
  readonly resize: (size: Terminal.Size) => void;
};

type Mount<A, E, R> = (
  callbacks: Callbacks<A, E>
) => Effect.Effect<Root, never, R | Scope.Scope>;

const connect = <A, E, R>(
  terminal: Terminal.Terminal,
  writer: Writer,
  result: Deferred.Deferred<A, SessionError<E>>,
  mount: Mount<A, E, R>
) =>
  Effect.gen(function* () {
    const sizes = yield* terminal.size;
    const first = yield* Effect.option(Queue.take(sizes));

    if (Option.isNone(first)) return yield* new Terminal.QuitError();

    let size = first.value;
    let revision = 0;
    let last: Content | undefined;

    const active = () => !Deferred.isDoneUnsafe(result);
    const finish = (outcome: Effect.Effect<A, SessionError<E>>) => {
      if (Deferred.doneUnsafe(result, outcome)) writer.stop();
    };
    const commit = (content: Content) => {
      if (!active()) return;

      last = content;
      writer.offer({ size, content, revision: ++revision });
    };

    const root = yield* mount({
      initial: size,
      commit,
      fail: (error) => finish(Effect.fail(error)),
      emit: (accept) => {
        if (!active()) return;

        const outcome = accept();

        if (Option.isSome(outcome)) finish(Effect.succeed(outcome.value));
      },
    });

    if (active()) {
      yield* listen(terminal, sizes, {
        active,
        key: root.key,
        resize: (next) => {
          size = next;
          root.resize(next);
        },
        revision: () => revision,
        repaint: () => {
          if (last) commit(last);
        },
        fail: (cause) => finish(Effect.failCause(cause)),
      });
    }

    return yield* Deferred.await(result);
  });

/** @internal */
export const runSession = <A, E, R>(
  mount: Mount<A, E, R>
): Effect.Effect<A, SessionError<E>, R | Terminal.Terminal> =>
  Effect.gen(function* () {
    const terminal = yield* Terminal.Terminal;
    const writer = yield* makeWriter((frame) =>
      terminal
        .display(frame)
        .pipe(Effect.provideService(CurrentFrame, Option.some(frame)))
    );
    const result = yield* Deferred.make<A, SessionError<E>>();

    const close = Effect.sync(() => {
      writer.stop();
      Deferred.doneUnsafe(result, Effect.interrupt);
    });
    // After an emit or cancellation wins there is no waiter. Joining the
    // worker must still report any failure of the active display.
    const paint = writer.run.pipe(
      Effect.catchCause((cause) =>
        Deferred.failCause(result, cause).pipe(
          Effect.flatMap((delivered) =>
            delivered ? Effect.void : Effect.failCause(cause)
          )
        )
      )
    );

    return yield* terminal.display(enter).pipe(
      // A terminal may have started a write that cannot be cancelled.
      Effect.uninterruptible,
      Effect.andThen(
        Effect.acquireUseRelease(
          Effect.forkChild(paint, { uninterruptible: true }),
          // Stop accepting frames before reader and component finalizers can suspend.
          () =>
            Effect.scoped(
              connect(terminal, writer, result, mount).pipe(
                Effect.ensuring(close)
              )
            ),
          // Interrupted startup may skip the inner finalizer.
          (worker) => Effect.andThen(close, Fiber.join(worker))
        )
      ),
      Effect.onExit(() => terminal.display(leave))
    );
  });
