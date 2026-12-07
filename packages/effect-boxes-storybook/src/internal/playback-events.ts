export const playbackParameter = "terminalPlayback";
export const playbackCommandEvent = "effect-boxes/playback/command";
export const playbackStatusEvent = "effect-boxes/playback/status";

export type PlaybackKind = "prompt" | "animation";
export type PlaybackCommand =
  | "restart"
  | "toggle"
  | "step"
  | "reset"
  | "get-status";
