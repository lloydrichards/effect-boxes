import { expect, waitFor, within } from "storybook/test";
import type { TerminalSizing } from "./internal/playback-events.js";
import { sessions } from "./internal/terminal-session.js";

/** Captures the visible grid, cursor and active buffer at the time of a `screen()` call. */
export interface TerminalScreen {
  /** Full viewport rows, including blank cells and blank rows. */
  readonly rows: readonly string[];
  /** Zero-based coordinates in the active screen. */
  readonly cursor: { readonly row: number; readonly column: number };
  readonly buffer: "normal" | "alternate";
}

/**
 * Drives a running terminal. Call `press` with keyboard syntax such as
 * `"{ArrowDown}{Enter}"` or `paste` to insert literal text.
 * `expectRows` trims trailing spaces and blank rows unless `exact` is true.
 * Pass `"canvas"` to `resize` to follow the canvas after a fixed-size test.
 */
export interface TerminalDriver {
  readonly input: HTMLTextAreaElement;
  screen(): TerminalScreen;
  focus(): Promise<void>;
  press(keys: string): Promise<void>;
  paste(text: string): Promise<void>;
  /** Resize the live grid in cells, or follow the preview canvas again. */
  resize(size: TerminalSizing): Promise<void>;
  restart(): Promise<void>;
  /** Advance the paused animation clock by a whole number of milliseconds. */
  advanceBy(milliseconds: number): Promise<void>;
  step(): Promise<void>;
  expectText(text: string | RegExp): Promise<void>;
  expectRows(
    rows: readonly string[],
    options?: { exact?: boolean }
  ): Promise<void>;
}

/**
 * Finds the program terminal in a story canvas and drives it through browser input.
 * Pass its region label when the canvas contains several terminals.
 * @category utilities
 * @example
 * ```typescript
 * import { terminalFor } from "@effect-boxes/storybook/test";
 *
 * const play = async (context: Parameters<typeof terminalFor>[0]) => {
 *   const terminal = await terminalFor(context);
 *   await terminal.press("{ArrowDown}{Enter}");
 *   await terminal.expectText("You chose: vue");
 * };
 * ```
 */
export async function terminalFor(
  {
    canvasElement,
    userEvent,
  }: {
    canvasElement: HTMLElement;
    userEvent: {
      click(element: Element): Promise<unknown>;
      keyboard(keys: string): Promise<unknown>;
      paste(text: string): Promise<unknown>;
    };
  },
  label?: string
): Promise<TerminalDriver> {
  const current = (checkFailure = true) => {
    const root = label
      ? within(canvasElement).getByRole("region", { name: label })
      : canvasElement;
    const hosts = root.querySelectorAll("[data-terminal-session]");
    if (hosts.length !== 1 || !hosts[0])
      throw new Error(`Expected one program terminal, found ${hosts.length}`);
    const session = sessions.get(hosts[0]);
    if (!session) throw new Error("The terminal session has not started");
    const error = hosts[0].parentElement?.querySelector('[role="alert"]');
    if (checkFailure && error)
      throw new Error(error.textContent ?? "Terminal program failed");
    return session;
  };
  await waitFor(() => current(false));
  const screen = (): TerminalScreen => {
    const { emulator } = current();
    const buffer = emulator.buffer.active;
    return {
      rows: Array.from(
        { length: emulator.rows },
        (_, i) =>
          buffer.getLine(buffer.viewportY + i)?.translateToString(false) ?? ""
      ),
      cursor: { row: buffer.cursorY, column: buffer.cursorX },
      buffer: buffer.type,
    };
  };
  const input = () => {
    const element = current().emulator.textarea;
    if (!element) throw new Error("The terminal input is unavailable");
    return element;
  };
  const focus = async () => {
    const element = input();
    if (element.ownerDocument.activeElement !== element)
      await userEvent.click(element);
    await expect(element).toHaveFocus();
  };
  return {
    get input() {
      return input();
    },
    screen,
    focus,
    async press(keys) {
      await focus();
      await userEvent.keyboard(keys);
    },
    async paste(text) {
      await focus();
      await userEvent.paste(text);
    },
    async resize(size) {
      await current().resize(size);
    },
    async restart() {
      const previous = current(false);
      previous.restart();
      await waitFor(() => {
        if (current(false) === previous)
          throw new Error("Waiting for a fresh terminal");
      });
    },
    async advanceBy(milliseconds) {
      const { playback } = current();
      if (!playback) throw new Error("Advance requires animation playback");
      await playback.advanceBy(milliseconds);
    },
    async step() {
      const { playback } = current();
      if (!playback) throw new Error("Step requires animation playback");
      await waitFor(() => {
        if (!playback.step())
          throw new Error("Waiting for a paused Effect sleep");
      });
    },
    async expectText(text) {
      await waitFor(async () => {
        const output = screen()
          .rows.map((row) => row.trimEnd())
          .join("\n");
        if (typeof text === "string") await expect(output).toContain(text);
        else await expect(output).toMatch(text);
      });
    },
    async expectRows(rows, options) {
      await waitFor(async () => {
        const actual = screen().rows;
        if (options?.exact) await expect(actual).toEqual(rows);
        else {
          const visible = actual.map((row) => row.trimEnd());
          while (visible.at(-1) === "") visible.pop();
          await expect(visible).toEqual(rows);
        }
      });
    },
  };
}
