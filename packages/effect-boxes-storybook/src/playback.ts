import { useLayoutEffect, useRef } from "react";
import { addons } from "storybook/preview-api";
import {
  type PlaybackCommand,
  type PlaybackTime,
  playbackCommandEvent,
  playbackStatusEvent,
} from "./internal/playback-events.js";

export {
  type PlaybackCommand,
  type PlaybackKind,
  type PlaybackTime,
  playbackParameter,
} from "./internal/playback-events.js";

/**
 * Sends a playback command to the mounted story from a `play` function.
 *
 * @category playback
 * @example
 * ```typescript
 * import { sendPlaybackCommand } from "@effect-boxes/storybook/playback";
 *
 * const play = ({ id }: { id: string }) => sendPlaybackCommand(id, "step");
 * ```
 */
export function sendPlaybackCommand(
  storyId: string,
  command: PlaybackCommand
): void {
  addons.getChannel().emit(playbackCommandEvent, storyId, command);
}

/**
 * Updates the terminal toolbar with the story's current animation state.
 * Pass `false` for `canStep` when the story has no frames left to advance.
 *
 * @category playback
 * @example
 * ```typescript
 * import { reportPlaybackStatus } from "@effect-boxes/storybook/playback";
 *
 * const reportPaused = (storyId: string) => reportPlaybackStatus(storyId, false);
 * ```
 */
export function reportPlaybackStatus(
  storyId: string,
  running: boolean,
  canStep = !running,
  time?: PlaybackTime
): void {
  addons
    .getChannel()
    .emit(playbackStatusEvent, storyId, running, canStep, time);
}

/**
 * Receives playback commands for the supplied story ID while the component is mounted.
 *
 * @category playback
 * @example
 * ```typescript
 * import { usePlaybackCommands } from "@effect-boxes/storybook/playback";
 *
 * function Prompt({ storyId, restart }: { storyId: string; restart: () => void }) {
 *   usePlaybackCommands(storyId, (command) => {
 *     if (command === "restart") restart();
 *   });
 *   return null;
 * }
 * ```
 */
export function usePlaybackCommands(
  storyId: string | undefined,
  handleCommand: (command: PlaybackCommand) => void
): void {
  const handle = useRef(handleCommand);

  useLayoutEffect(() => {
    handle.current = handleCommand;
  }, [handleCommand]);

  // Storybook can start play as soon as the first frame is committed.
  useLayoutEffect(() => {
    if (!storyId) return;

    const channel = addons.getChannel();
    const receive = (target: string, command: PlaybackCommand) => {
      if (target === storyId) handle.current(command);
    };
    channel.on(playbackCommandEvent, receive);
    return () => channel.off(playbackCommandEvent, receive);
  }, [storyId]);
}
