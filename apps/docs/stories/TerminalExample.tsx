import {
  type PlaybackCommand,
  type PlaybackKind,
  reportPlaybackStatus,
  usePlaybackCommands,
} from "@effect-boxes/storybook/playback";
import { Terminal as Emulator } from "@xterm/xterm";
import {
  Cause,
  Clock,
  Effect,
  Exit,
  Fiber,
  FileSystem,
  Option,
  Path,
  Queue,
  Terminal,
} from "effect";
import { type ReactElement, useEffect, useId, useRef, useState } from "react";
import { progressClock } from "./progress-clock";
import "@xterm/xterm/css/xterm.css";
import "./terminal-example.css";

interface TerminalExampleProps {
  readonly storyId: string;
  readonly kind: PlaybackKind;
  readonly label: string;
  readonly instructions: string;
  readonly initialOutput?: string;
  readonly program: Effect.Effect<
    void,
    unknown,
    FileSystem.FileSystem | Path.Path | Terminal.Terminal
  >;
}

const keys = new Map([
  ["ArrowUp", "up"],
  ["ArrowDown", "down"],
  ["Enter", "return"],
]);

export function TerminalExample({
  storyId,
  kind,
  label,
  instructions,
  initialOutput,
  program,
}: TerminalExampleProps): ReactElement {
  const host = useRef<HTMLDivElement>(null);
  const receive = useRef<(command: PlaybackCommand) => void>(() => {});
  const instructionsId = useId();
  const [session, setSession] = useState({ playing: false });
  const [error, setError] = useState<string>();
  usePlaybackCommands(storyId, (command) => receive.current(command));

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    setError(undefined);
    const acceptsInput = kind === "prompt";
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
      cols: 40,
      rows: 7,
      convertEol: true,
      scrollback: 0,
      screenReaderMode: true,
      disableStdin: !acceptsInput,
      fontFamily: '"JetBrains Mono Variable", monospace',
      fontSize: 14,
      theme: theme(),
    });
    const mount = element.appendChild(document.createElement("div"));
    emulator.open(mount);
    emulator.textarea?.setAttribute("aria-describedby", instructionsId);
    if (!acceptsInput && emulator.textarea) emulator.textarea.tabIndex = -1;
    const updateTheme = () => {
      emulator.options.theme = theme();
    };
    scheme.addEventListener("change", updateTheme);

    const input = Effect.runSync(Queue.make<Terminal.UserInput, Cause.Done>());
    if (acceptsInput) {
      emulator.attachCustomKeyEventHandler((event) => {
        if (event.key === "Tab") return false;
        if (event.type !== "keydown") return true;
        if (event.ctrlKey && event.key.toLowerCase() === "c") {
          event.preventDefault();
          Queue.endUnsafe(input);
          return false;
        }
        const name = keys.get(event.key);
        if (!name) return true;
        event.preventDefault();
        Queue.offerUnsafe(input, {
          key: {
            name,
            ctrl: event.ctrlKey,
            meta: event.metaKey,
            shift: event.shiftKey,
          },
          input: Option.none(),
        });
        return false;
      });
    }
    const terminal = Terminal.make({
      columns: Effect.succeed(emulator.cols),
      rows: Effect.succeed(emulator.rows),
      size: Effect.acquireRelease(
        Queue.sliding<Terminal.Size, Cause.Done>(1).pipe(
          Effect.tap((sizes) =>
            Queue.offer(sizes, { columns: emulator.cols, rows: emulator.rows })
          )
        ),
        Queue.shutdown
      ),
      readInput: Effect.succeed(input),
      readLine: Effect.fail(new Terminal.QuitError({})),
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
      Effect.provideService(Terminal.Terminal, terminal),
      Effect.provide([FileSystem.layerNoop({}), Path.layer])
    );
    let finished = false;
    const report = (running: boolean) =>
      reportPlaybackStatus(storyId, running, !finished && !running);
    const playback = acceptsInput
      ? undefined
      : progressClock(
          Effect.runSync(Clock.clockWith(Effect.succeed)),
          session.playing,
          report
        );
    receive.current = (command) => {
      if (command === (acceptsInput ? "restart" : "reset")) {
        setSession({ playing: false });
      } else if (playback && command === "toggle" && finished) {
        setSession({ playing: true });
      } else {
        playback?.command(command);
      }
    };
    playback?.command("get-status");
    const fiber = Effect.runFork(
      playback ? Effect.provideService(run, Clock.Clock, playback.clock) : run
    );
    const unobserve = fiber.addObserver((exit) => {
      finished = true;
      playback?.finish();
      if (Exit.isFailure(exit)) setError(Cause.pretty(exit.cause));
    });

    return () => {
      unobserve();
      receive.current = () => {};
      scheme.removeEventListener("change", updateTheme);
      mount.remove();
      Effect.runFork(
        Fiber.interrupt(fiber).pipe(
          Effect.ensuring(
            Effect.sync(() => {
              Queue.endUnsafe(input);
              emulator.dispose();
            })
          )
        )
      );
    };
  }, [initialOutput, instructionsId, kind, program, session, storyId]);

  return (
    <section className="docs-terminal-example" aria-label={label}>
      <div ref={host} className="docs-terminal-emulator" />
      <p id={instructionsId}>{instructions}</p>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
