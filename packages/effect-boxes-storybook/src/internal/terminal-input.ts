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
): {
  readLine: Terminal.Terminal["readLine"];
  resizeGrid: (columns: number, rows: number) => Promise<void>;
} {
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
  let writes = 0;
  const echo = (text: string, parsed?: () => void) => {
    writes++;
    emulator.write(text, () => {
      writes--;
      parsed?.();
    });
  };
  const resizeGrid = async (columns: number, rows: number) => {
    // Reflow only after xterm has parsed the input being edited, including pastes.
    while (writes > 0)
      await new Promise<void>((resolve) => emulator.write("", resolve));
    emulator.resize(columns, rows);
  };
  const segmenter = new Intl.Segmenter();
  const readLine = Effect.gen(function* () {
    const previousReflow = emulator.options.reflowCursorLine;
    // xterm normally leaves the cursor's logical line for the application to redraw.
    emulator.options.reflowCursorLine = true;
    let columns = emulator.cols;
    const resize = emulator.onResize(({ cols }) => {
      if (columns === cols) return;
      columns = cols;
      const buffer = emulator.buffer.active;
      const row = buffer.getLine(buffer.baseY + buffer.cursorY);
      if (!row) return;
      for (let column = cols - 1; column >= 0; column--) {
        const cell = row.getCell(column);
        if (!cell?.getChars()) continue;
        const end = column + cell.getWidth();
        // Printing the final glyph restores a pending wrap when the row is full.
        echo(
          end === cols
            ? `\x1b[${column + 1}G${cell.getChars()}`
            : `\x1b[${end + 1}G`
        );
        return;
      }
      echo("\r");
    });
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        resize.dispose();
        emulator.options.reflowCursorLine = previousReflow;
      })
    );
    let line = "";
    while (true) {
      const event = yield* Queue.take(input).pipe(
        Effect.mapError(() => new Terminal.QuitError({}))
      );
      if (event.key.name === "return") {
        echo("\r\n");
        return line;
      }
      if (event.key.name === "backspace") {
        const last = Array.from(segmenter.segment(line)).at(-1);
        if (last) {
          line = line.slice(0, last.index);
          // Reverse wrap lets BS reach the pending last column and cross soft wraps.
          const width = Box.char(last.segment).cols;
          const erase = "\b\x1b[X".repeat(width);
          const sequence = emulator.modes.reverseWraparoundMode
            ? erase
            : `\x1b[?45h${erase}\x1b[?45l`;
          if (width === 2) {
            yield* Effect.callback<void>((resume) => {
              echo(sequence, () => {
                const buffer = emulator.buffer.active;
                const row = buffer.baseY + buffer.cursorY;
                const margin = buffer
                  .getLine(row - 1)
                  ?.getCell(emulator.cols - 1);
                if (
                  buffer.cursorX === 0 &&
                  buffer.cursorY > 0 &&
                  buffer.getLine(row)?.isWrapped &&
                  margin?.getWidth() === 1 &&
                  margin.getChars() === ""
                ) {
                  // A wide character wrapped one cell early. Reverse-wrap and
                  // move past the preceding character into that free cell.
                  const back = "\b\x1b[C";
                  echo(
                    emulator.modes.reverseWraparoundMode
                      ? back
                      : `\x1b[?45h${back}\x1b[?45l`
                  );
                }
                resume(Effect.void);
              });
            });
          } else echo(sequence);
        }
      } else if (Option.isSome(event.input)) {
        line += event.input.value;
        echo(event.input.value);
      }
    }
  });
  return { readLine: Effect.scoped(readLine), resizeGrid };
}
