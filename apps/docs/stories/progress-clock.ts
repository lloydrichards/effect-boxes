import type { PlaybackCommand } from "@effect-boxes/storybook/playback";
import { type Clock, Duration, Effect } from "effect";

export function progressClock(
  clock: Clock.Clock,
  playing: boolean,
  report: (running: boolean) => void
) {
  let running = playing;
  let wait: { remaining: number; resume: () => void } | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let started = 0;

  const pause = () => {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    if (wait) {
      wait.remaining = Math.max(
        0,
        wait.remaining - (performance.now() - started)
      );
    }
  };
  const advance = () => {
    pause();
    const pending = wait;
    wait = undefined;
    pending?.resume();
  };
  const schedule = () => {
    if (!running || !wait) return;
    started = performance.now();
    timer = setTimeout(advance, wait.remaining);
  };

  const playbackClock: Clock.Clock = {
    ...clock,
    sleep: (duration) =>
      Effect.callback<void>((resume) => {
        wait = {
          remaining: Duration.toMillis(duration),
          resume: () => resume(Effect.void),
        };
        schedule();
        return Effect.sync(() => {
          pause();
          wait = undefined;
        });
      }),
  };

  return {
    clock: playbackClock,
    command(command: PlaybackCommand) {
      switch (command) {
        case "toggle":
          running = !running;
          if (running) schedule();
          else pause();
          report(running);
          break;
        case "step":
          if (!running) advance();
          break;
        case "get-status":
          report(running);
          break;
      }
    },
    finish() {
      pause();
      wait = undefined;
      running = false;
      report(false);
    },
  };
}
