import * as Ansi from "effect-boxes/Ansi";
import * as Box from "effect-boxes/Box";
import type { Formation, Journey } from "./Model.ts";

export interface ViewInput {
  readonly width: number;
  readonly rows: number;
  readonly mode: "Recorded" | "Live";
  readonly anchor: number;
  readonly minimum: number;
  readonly draft: number | null;
  readonly pin: Journey | null;
  readonly pinMinimum: number;
  readonly journeys: readonly Journey[];
  readonly selected: Journey | null;
  readonly panel: "journeys" | "coaches" | "transfers" | "stops";
  readonly formation: Formation | null;
  readonly coachClass: number;
  readonly bikes: boolean;
  readonly sector: number;
  readonly legIndex: number;
  readonly stopIndex?: number;
  readonly busy: boolean;
  readonly error: string;
}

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
  mint = "#69edbd";

export function ink(self: Tile, fg: string, bg?: string, bold = false): Tile {
  const foreground = Ansi.colorHex(fg);
  const colors = bg
    ? Ansi.combine(foreground, Ansi.bgColorHex(bg))
    : foreground;
  return Box.annotate(self, bold ? Ansi.combine(colors, Ansi.bold) : colors);
}

export function label(
  text: string,
  fg = white,
  bg?: string,
  bold = false
): Tile {
  return ink(Box.line(text), fg, bg, bold);
}

export function row(...parts: Tile[]): Tile {
  return Box.hcat(parts, Box.top);
}
export function stack(...parts: Tile[]): Tile {
  return Box.vcat(parts, Box.left);
}
export function gap(height = 1): Tile {
  return Box.emptyBox(height, 1);
}
export function fit(self: Tile, width: number): Tile {
  return Box.alignHoriz(self, Box.left, Math.max(0, width));
}
export function between(width: number, left: Tile, right: Tile): Tile {
  return row(fit(left, width - right.cols), right);
}
export function divider(width: number): Tile {
  return label("─".repeat(width), rule);
}
export function badge(text: string, active: boolean): Tile {
  return label(
    `${active ? "›" : " "}${text} `,
    active ? navy : white,
    active ? yellow : slate,
    true
  );
}
export function duration(minutes: number): string {
  const seconds = Math.round(minutes * 60);
  if (seconds % 60 === 0) return `${seconds / 60} min`;
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m${seconds % 60}s`;
}

export function elapsed(minutes: number): string {
  return minutes < 60
    ? `${minutes}m`
    : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
