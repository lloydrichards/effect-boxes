import type { Terminal } from "@xterm/xterm";

interface Session {
  readonly emulator: Terminal;
  readonly restart: () => void;
  readonly playback: { step: () => boolean } | undefined;
}

export const sessions = new WeakMap<Element, Session>();
