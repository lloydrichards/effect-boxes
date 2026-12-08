import { Terminal as Emulator } from "@xterm/xterm";
import {
  Cause,
  Clock,
  Effect,
  Exit,
  Fiber,
  FileSystem,
  Path,
  Queue,
  type Scope,
  Semaphore,
  Terminal,
} from "effect";
import { type ReactElement, useEffect, useId, useRef, useState } from "react";
import { playbackClock } from "./internal/playback-clock.js";
import type { TerminalSizing } from "./internal/playback-events.js";
import { connectInput } from "./internal/terminal-input.js";
import { sessions } from "./internal/terminal-session.js";
import { connectSize } from "./internal/terminal-size.js";
import {
  type PlaybackCommand,
  type PlaybackKind,
  reportPlaybackStatus,
  usePlaybackCommands,
} from "./playback.js";
import "@xterm/xterm/css/xterm.css";
import "../terminal.css";

export type TerminalProgram = Effect.Effect<
  unknown,
  unknown,
  FileSystem.FileSystem | Path.Path | Terminal.Terminal | Scope.Scope
>;

export interface TerminalOptions {
  readonly label?: string;
  readonly playback?: PlaybackKind;
  readonly instructions?: string;
  readonly initialOutput?: string;
  readonly columns?: number;
  readonly rows?: number;
}

/** @internal */
export function ProgramTerminal({
  storyId,
  kind,
  label,
  instructions,
  initialOutput,
  program,
  columns,
  rows = 7,
}: TerminalOptions & {
  storyId: string;
  kind: PlaybackKind;
  program: TerminalProgram;
}): ReactElement {
  const host = useRef<HTMLDivElement>(null);
  const sizing = useRef<TerminalSizing>("canvas");
  const receive = useRef<(command: PlaybackCommand) => void>(() => {});
  const instructionsId = useId();
  const [session, setSession] = useState({ playing: false });
  const [sessionLock] = useState(() => Semaphore.makeUnsafe(1));
  const [error, setError] = useState<string>();
  usePlaybackCommands(storyId, (command) => receive.current(command));

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    setError(undefined);
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    const theme = () =>
      scheme.matches
        ? {
            background: "#171d26",
            foreground: "#e8edf3",
            cyan: "#73d2d0",
            green: "#75ce9d",
          }
        : {
            background: "#f4f6f8",
            foreground: "#262f3c",
            cyan: "#0d6365",
            green: "#146540",
          };
    const emulator = new Emulator({
      cols: columns ?? 40,
      rows,
      convertEol: true,
      scrollback: 0,
      screenReaderMode: true,
      fontFamily: '"JetBrains Mono Variable", monospace',
      fontSize: 14,
      theme: theme(),
    });
    const mount = element.appendChild(document.createElement("div"));
    emulator.open(mount);
    const input = Effect.runSync(Queue.make<Terminal.UserInput, Cause.Done>());
    const { readLine, resizeGrid } = connectInput(emulator, input);
    const sizeControl = connectSize(
      storyId,
      emulator,
      mount,
      resizeGrid,
      sizing,
      rows,
      columns
    );
    if (instructions)
      emulator.textarea?.setAttribute("aria-describedby", instructionsId);
    const updateTheme = () => {
      emulator.options.theme = theme();
    };
    scheme.addEventListener("change", updateTheme);

    const terminal = Terminal.make({
      columns: Effect.sync(() => emulator.cols),
      rows: Effect.sync(() => emulator.rows),
      size: Effect.gen(function* () {
        const sizes = yield* Effect.acquireRelease(
          Queue.sliding<Terminal.Size, Cause.Done>(1),
          Queue.shutdown
        );
        yield* Effect.acquireRelease(
          Effect.sync(() => {
            Queue.offerUnsafe(sizes, {
              columns: emulator.cols,
              rows: emulator.rows,
            });
            return emulator.onResize(({ cols, rows }) => {
              Queue.offerUnsafe(sizes, { columns: cols, rows });
            });
          }),
          (listener) => Effect.sync(() => listener.dispose())
        );
        return sizes;
      }),
      readInput: Effect.succeed(input),
      readLine,
      display: (text) =>
        Effect.callback<void>((resume) => {
          emulator.write(text, () => resume(Effect.void));
        }),
    });
    const run = (
      initialOutput
        ? Effect.andThen(terminal.display(initialOutput), program)
        : program
    ).pipe(
      Effect.scoped,
      sessionLock.withPermit,
      Effect.provideService(Terminal.Terminal, terminal),
      Effect.provide([FileSystem.layerNoop({}), Path.layer])
    );
    let finished = false;
    let active = true;
    const playback =
      kind === "animation"
        ? playbackClock(
            Effect.runSync(Clock.clockWith(Effect.succeed)),
            session.playing,
            (running, canStep) => {
              if (active) reportPlaybackStatus(storyId, running, canStep);
            }
          )
        : undefined;
    const restart = () => setSession({ playing: false });
    receive.current = (command) => {
      if (command === "reset" || command === "restart") restart();
      else if (playback && command === "toggle" && finished)
        setSession({ playing: true });
      else playback?.command(command);
    };
    sessions.set(element, {
      emulator,
      restart,
      playback,
      resize: sizeControl.resize,
    });
    playback?.command("get-status");
    const fiber = Effect.runFork(
      playback ? Effect.provideService(run, Clock.Clock, playback.clock) : run
    );
    const unobserve = fiber.addObserver((exit) => {
      finished = true;
      Queue.endUnsafe(input);
      playback?.finish();
      if (Exit.isFailure(exit)) setError(Cause.pretty(exit.cause));
    });

    return () => {
      active = false;
      sizeControl.dispose();
      sessions.delete(element);
      unobserve();
      // Finalizers can sleep while releasing resources after the story unmounts.
      playback?.resume();
      receive.current = () => {};
      scheme.removeEventListener("change", updateTheme);
      mount.remove();
      Effect.runFork(
        Fiber.interrupt(fiber).pipe(
          Effect.ensuring(
            Effect.sync(() => {
              Queue.endUnsafe(input);
              playback?.finish();
              emulator.dispose();
            })
          )
        )
      );
    };
  }, [
    columns,
    rows,
    initialOutput,
    instructions,
    instructionsId,
    kind,
    program,
    session,
    sessionLock,
    storyId,
  ]);

  return (
    <section className="effect-boxes-program" aria-label={label}>
      <div
        ref={host}
        className="effect-boxes-emulator"
        data-terminal-session=""
      />
      {instructions && <p id={instructionsId}>{instructions}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
