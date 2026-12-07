import type { Terminal } from "@xterm/xterm";

import type { TerminalSizing } from "./playback-events.js";

interface Session {
  readonly resize: (size: TerminalSizing) => Promise<void>;
  readonly emulator: Terminal;
  readonly restart: () => void;
  readonly playback:
    | {
        step: () => boolean;
        advanceBy: (milliseconds: number) => Promise<void>;
      }
    | undefined;
}

export const sessions = new WeakMap<Element, Session>();
