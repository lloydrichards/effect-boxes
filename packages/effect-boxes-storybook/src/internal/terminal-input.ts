import type { Terminal as Emulator } from "@xterm/xterm";
import { type Cause, Effect, Option, Queue, Terminal } from "effect";
import * as Box from "effect-boxes/Box";

const names = new Map([
  ["ArrowUp", "up"],
  ["ArrowDown", "down"],
  ["ArrowLeft", "left"],
  ["ArrowRight", "right"],
  ["Enter", "return"],
  ["Escape", "escape"],
  ["Backspace", "backspace"],
  ["Delete", "delete"],
  ["Home", "home"],
  ["End", "end"],
  ["PageUp", "pageup"],
  ["PageDown", "pagedown"],
  ["Insert", "insert"],
]);

export function connectInput(
  emulator: Emulator,
  input: Queue.Queue<Terminal.UserInput, Cause.Done>
): Terminal.Terminal["readLine"] {
  emulator.attachCustomKeyEventHandler((event) => {
    if (event.key === "Tab") return false;
    if (event.type !== "keydown" || event.isComposing || event.keyCode === 229)
      return true;
    if (event.ctrlKey && event.key.toLowerCase() === "v") return true;
    const name =
      names.get(event.key) ??
      (event.ctrlKey && event.key.length === 1
        ? event.key.toLowerCase()
        : undefined);
    if (!name) return true;
    event.preventDefault();
    if (event.ctrlKey && name === "c") Queue.endUnsafe(input);
    else
      Queue.offerUnsafe(input, {
        key: {
          name,
          ctrl: event.ctrlKey,
          shift: event.shiftKey,
          meta: event.metaKey || event.altKey,
        },
        input: Option.none(),
      });
    return false;
  });
  // xterm delivers committed text here for typing, composition, and paste.
  emulator.onData((text) => {
    if (text.startsWith("\x1b[200~") && text.endsWith("\x1b[201~"))
      text = text.slice(6, -6);
    else if (text.startsWith("\x1b")) return;
    for (const char of text.replaceAll("\r\n", "\r")) {
      const newline = char === "\r" || char === "\n";
      Queue.offerUnsafe(input, {
        key: {
          name: newline ? "return" : char.toLowerCase(),
          ctrl: false,
          meta: false,
          shift: char.toLowerCase() !== char,
        },
        input: newline ? Option.none() : Option.some(char),
      });
    }
  });
  const segmenter = new Intl.Segmenter();
  return Effect.gen(function* () {
    let line = "";
    while (true) {
      const event = yield* Queue.take(input).pipe(
        Effect.mapError(() => new Terminal.QuitError({}))
      );
      if (event.key.name === "return") {
        emulator.write("\r\n");
        return line;
      }
      if (event.key.name === "backspace") {
        const last = Array.from(segmenter.segment(line)).at(-1);
        if (last) {
          line = line.slice(0, last.index);
          // Reverse wrap lets BS reach the pending last column and cross soft wraps.
          const erase = "\b\x1b[X".repeat(Box.char(last.segment).cols);
          emulator.write(
            emulator.modes.reverseWraparoundMode
              ? erase
              : `\x1b[?45h${erase}\x1b[?45l`
          );
        }
      } else if (Option.isSome(event.input)) {
        line += event.input.value;
        emulator.write(event.input.value);
      }
    }
  });
}
