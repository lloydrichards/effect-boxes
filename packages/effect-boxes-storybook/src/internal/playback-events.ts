export const playbackParameter = "terminalPlayback";
export const playbackCommandEvent = "effect-boxes/playback/command";
export const advanceTimeEvent = "effect-boxes/playback/advance";
export interface PlaybackTime {
  readonly elapsed: number;
  readonly finished?: boolean;
  readonly canAdvance: boolean;
  readonly advancing: boolean;
}
export const playbackStatusEvent = "effect-boxes/playback/status";

export const sizeCommandEvent = "effect-boxes/terminal/resize";
export const sizeStatusEvent = "effect-boxes/terminal/size";
export type TerminalSizing = "canvas" | import("effect/Terminal").Size;
export interface SizeStatus {
  readonly canvas: boolean;
  readonly columns: number;
  readonly rows: number;
}

export type PlaybackKind = "prompt" | "animation";
export type PlaybackCommand =
  | "restart"
  | "toggle"
  | "step"
  | "reset"
  | "get-status";
