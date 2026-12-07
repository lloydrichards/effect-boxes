/** @effect-diagnostics unstableApiUsage:skip-file */

import { usePlaybackCommands } from "@effect-boxes/storybook/playback";
import { Terminal as Emulator } from "@xterm/xterm";
import {
  type Cause,
  Data,
  Effect,
  Fiber,
  FileSystem,
  Option,
  Path,
  Queue,
  Terminal,
} from "effect";
import { Prompt } from "effect/cli";
import * as Ansi from "effect-boxes/Ansi";
import * as Box from "effect-boxes/Box";
import * as Cmd from "effect-boxes/Cmd";
import { type ReactElement, useEffect, useId, useRef, useState } from "react";
import "@xterm/xterm/css/xterm.css";
import "./interactive-terminal.css";

const formats = ["Plain", "ANSI", "HTML"] as const;
const Action = Data.taggedEnum<Prompt.ActionDefinition>();
const clear = Box.renderPrettySync(Box.combine(Cmd.home, Cmd.eraseDown));
const keys = new Map([
  ["ArrowDown", "down"],
  ["ArrowUp", "up"],
  ["Enter", "return"],
]);

const selectFormat = Prompt.Custom<number, string>(0, {
  render: (_state, action) =>
    Effect.succeed(
      Action.$match(action, {
        Beep: () => "",
        NextFrame: ({ state }) =>
          Box.renderPrettySync(
            Box.vcat(
              [
                Box.text("Choose an output format").pipe(
                  Box.annotate(Ansi.bold)
                ),
                ...formats.map((format, index) =>
                  index === state
                    ? Box.text(`> ${format}`).pipe(Box.annotate(Ansi.cyan))
                    : Box.text(`  ${format}`)
                ),
              ],
              Box.left
            )
          ),
        Submit: ({ value }) =>
          Box.renderPrettySync(
            Box.text(`Selected ${value}`).pipe(Box.annotate(Ansi.green))
          ),
      })
    ),
  process: ({ key }, state) =>
    Effect.sync(() => {
      switch (key.name) {
        case "down":
          return Action.NextFrame({ state: (state + 1) % formats.length });
        case "up":
          return Action.NextFrame({
            state: (state + formats.length - 1) % formats.length,
          });
        case "return":
          return Action.Submit({ value: formats[state] ?? formats[0] });
        default:
          return Action.Beep();
      }
    }),
  clear: () => Effect.succeed(clear),
});

function SelectTerminal({
  instructionsId,
}: {
  instructionsId: string;
}): ReactElement {
  const host = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = host.current;
    if (!element) return;

    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    const theme = () =>
      scheme.matches
        ? {
            background: "#171d26",
            foreground: "#e8edf3",
            cyan: "#73d2d0",
            green: "#75ce9d",
            cursor: "#e8edf3",
            cursorAccent: "#171d26",
          }
        : {
            background: "#f4f6f8",
            foreground: "#262f3c",
            cyan: "#0d6365",
            green: "#146540",
            cursor: "#262f3c",
            cursorAccent: "#f4f6f8",
          };
    const emulator = new Emulator({
      cols: 30,
      rows: 5,
      convertEol: true,
      scrollback: 0,
      screenReaderMode: true,
      fontSize: 14,
      theme: theme(),
    });
    const mount = element.appendChild(document.createElement("div"));
    emulator.open(mount);
    emulator.textarea?.setAttribute("aria-describedby", instructionsId);

    const updateTheme = () => {
      emulator.options.theme = theme();
    };
    scheme.addEventListener("change", updateTheme);
    const queue = Effect.runSync(Queue.make<Terminal.UserInput, Cause.Done>());
    emulator.attachCustomKeyEventHandler((event) => {
      if (event.key === "Tab") return false;
      const name = event.type === "keydown" ? keys.get(event.key) : undefined;
      if (!name) return true;
      event.preventDefault();
      Effect.runSync(
        Queue.offer(queue, {
          key: {
            name,
            ctrl: event.ctrlKey,
            meta: event.metaKey,
            shift: event.shiftKey,
          },
          input: Option.none(),
        })
      );
      return false;
    });

    const terminal = Terminal.make({
      columns: Effect.sync(() => emulator.cols),
      rows: Effect.sync(() => emulator.rows),
      size: Effect.acquireRelease(
        Queue.sliding<Terminal.Size, Cause.Done>(1).pipe(
          Effect.tap((sizes) =>
            Queue.offer(sizes, { columns: emulator.cols, rows: emulator.rows })
          )
        ),
        Queue.shutdown
      ),
      readInput: Effect.succeed(queue),
      readLine: Effect.fail(new Terminal.QuitError({})),
      display: (text) =>
        Effect.callback<void>((resume) => {
          emulator.write(text, () => resume(Effect.void));
        }),
    });
    const prompt = Effect.runFork(
      Prompt.run(selectFormat).pipe(
        Effect.provideService(Terminal.Terminal, terminal),
        Effect.provide([FileSystem.layerNoop({}), Path.layer]),
        Effect.ensuring(Queue.end(queue))
      )
    );

    return () => {
      scheme.removeEventListener("change", updateTheme);
      mount.remove();
      Effect.runFork(
        Fiber.interrupt(prompt).pipe(
          Effect.ensuring(Effect.sync(() => emulator.dispose()))
        )
      );
    };
  }, [instructionsId]);

  return (
    <section
      ref={host}
      className="interactive-terminal-emulator"
      aria-label="Format terminal"
    />
  );
}

/** Runs a keyboard-driven Effect prompt in a browser terminal. */
export function InteractiveSelect({
  storyId,
}: {
  storyId?: string;
}): ReactElement {
  const [session, setSession] = useState(0);
  const instructionsId = useId();

  usePlaybackCommands(storyId, (command) => {
    if (command === "restart") setSession((current) => current + 1);
  });

  return (
    <div className="interactive-terminal">
      <SelectTerminal key={session} instructionsId={instructionsId} />
      <p id={instructionsId}>
        Focus the terminal. Use the Up and Down arrow keys to choose a format,
        then press Enter.
      </p>
    </div>
  );
}
