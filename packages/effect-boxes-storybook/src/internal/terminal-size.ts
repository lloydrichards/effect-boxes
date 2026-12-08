import { FitAddon } from "@xterm/addon-fit";
import type { Terminal as Emulator } from "@xterm/xterm";
import { addons } from "storybook/preview-api";
import {
  sizeCommandEvent,
  sizeStatusEvent,
  type TerminalSizing,
} from "./playback-events.js";

export function connectSize(
  storyId: string,
  emulator: Emulator,
  mount: HTMLElement,
  resizeGrid: (columns: number, rows: number) => Promise<void>,
  sizing: { current: TerminalSizing },
  preferredRows: number,
  preferredColumns?: number
) {
  const fit = new FitAddon();
  emulator.loadAddon(fit);
  const screen = mount.querySelector<HTMLElement>(".xterm-screen");
  const channel = addons.getChannel();
  const report = () =>
    channel.emit(sizeStatusEvent, storyId, {
      canvas: sizing.current === "canvas",
      columns: emulator.cols,
      rows: emulator.rows,
    });
  const fitCanvas = () => {
    if (
      sizing.current !== "canvas" ||
      !screen?.offsetHeight ||
      !mount.clientWidth
    )
      return;
    const cellHeight = screen.offsetHeight / emulator.rows;
    mount.style.setProperty(
      "--preferred-height",
      `${Math.ceil(cellHeight * preferredRows)}px`
    );
    const available = fit.proposeDimensions();
    if (available)
      return resizeGrid(
        Math.min(available.cols, preferredColumns ?? available.cols),
        Math.min(available.rows, preferredRows)
      );
  };
  const resize = async (size: TerminalSizing) => {
    if (
      size !== "canvas" &&
      (!Number.isSafeInteger(size.columns) ||
        size.columns < 2 ||
        !Number.isSafeInteger(size.rows) ||
        size.rows < 1)
    ) {
      throw new RangeError(
        "Terminal size requires at least two columns and one row in whole cells"
      );
    }
    sizing.current = size;
    mount.dataset.sizing = size === "canvas" ? "canvas" : "fixed";
    const resized =
      size === "canvas" ? fitCanvas() : resizeGrid(size.columns, size.rows);
    report();
    return resized;
  };
  const receive = (target: string, command: TerminalSizing | "get-size") => {
    if (target !== storyId) return;
    if (command === "get-size") report();
    else resize(command);
  };
  const changes = emulator.onResize(report);
  const observer = new ResizeObserver(fitCanvas);
  observer.observe(mount);
  if (screen) observer.observe(screen);
  channel.on(sizeCommandEvent, receive);
  resize(sizing.current);
  return {
    resize,
    dispose() {
      changes.dispose();
      observer.disconnect();
      channel.off(sizeCommandEvent, receive);
      channel.emit(sizeStatusEvent, storyId, undefined);
    },
  };
}
