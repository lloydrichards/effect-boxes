/** Names the story parameter for choosing a playback mode. The terminal-specific `parameters.terminal.playback` takes precedence. */
export const playbackParameter = "terminalPlayback";
export const playbackCommandEvent = "effect-boxes/playback/command";
export const advanceTimeEvent = "effect-boxes/playback/advance";
/** Reports elapsed time in milliseconds and whether a clock advance is possible or in progress. */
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

/** Selects interactive prompt input or an animation clock that can pause and step. */
export type PlaybackKind = "prompt" | "animation";
/** Identifies the toolbar action sent to the current story. Respond to `"get-status"` by reporting the current playback state. */
export type PlaybackCommand =
  | "restart"
  | "toggle"
  | "step"
  | "reset"
  | "get-status";
