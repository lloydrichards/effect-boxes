import { Number, String } from "effect";
import * as Ansi from "effect-boxes/Ansi";
import * as Box from "effect-boxes/Box";

export type Tile = Box.Box<Ansi.AnsiStyle>;

export const navy = "#0c1b31",
  strip = "#193351",
  slate = "#244260",
  red = "#ca2035",
  white = "#f6faff",
  ice = "#96cdff",
  gray = "#abc2db",
  rule = "#4d6a8c",
  yellow = "#ffd36a",
  pale = "#d5e8f2";

export const ink = (
  self: Tile,
  fg: string,
  bg?: string,
  bold = false
): Tile => {
  const foreground = Ansi.colorHex(fg);

  const colors = bg
    ? Ansi.combine(foreground, Ansi.bgColorHex(bg))
    : foreground;

  return Box.annotate(self, bold ? Ansi.combine(colors, Ansi.bold) : colors);
};

export const label = (
  text: string,
  fg = white,
  bg?: string,
  bold = false
): Tile => ink(Box.line(text), fg, bg, bold);

export const row = (...parts: Array<Tile>): Tile => Box.hcat(parts, Box.top);

export const stack = (...parts: Array<Tile>): Tile => Box.vcat(parts, Box.left);

export const gap = (height = 1): Tile => Box.emptyBox(height, 1);

export const fit = (self: Tile, width: number): Tile =>
  Box.alignHoriz(self, Box.left, Number.max(0, width));

export const between = (width: number, left: Tile, right: Tile): Tile =>
  row(fit(left, width - right.cols), right);

export const divider = (width: number): Tile =>
  label(String.repeat("─", width), rule);

export const elapsed = (minutes: number): string => {
  return minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)}h ${String.padStart(`${minutes % 60}`, 2, "0")}m`;
};

const timeZone = "Europe/Zurich";

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone,
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
});

const calendar = new Intl.DateTimeFormat("en-GB", {
  timeZone,
  day: "numeric",
  month: "short",
  year: "numeric",
});

export const time = (ms: number): string => clock.format(ms);
export const date = (ms: number): string => calendar.format(ms);

// ISO dates parse at UTC midnight, even when the Swiss day spans 23 or 25 hours.
const isoDay = new Intl.DateTimeFormat("sv-SE", { timeZone });

export const display = (ms: number, checked: number): string => {
  const days =
    (Date.parse(isoDay.format(ms)) - Date.parse(isoDay.format(checked))) /
    86_400_000;

  return days > 0 ? `${time(ms)} +${days}` : time(ms);
};
