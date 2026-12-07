import { type Clock, Duration, Effect } from "effect";
import type { PlaybackCommand } from "./playback-events.js";

/** Gates Effect sleeps for the existing Play, Pause, and Step controls. */
export function playbackClock(
  clock: Clock.Clock,
  playing: boolean,
  report: (running: boolean, canStep: boolean) => void
) {
  const sleepers = new Set<{ at: number; wake: () => void }>();
  let running = playing;
  let elapsed = 0;
  let started = performance.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const now = () => elapsed + (running ? performance.now() - started : 0);
  const nextDeadline = () => {
    let next = Infinity;
    for (const sleeper of sleepers) next = Math.min(next, sleeper.at);
    return next;
  };
  const canStep = () => !running && Number.isFinite(nextDeadline());
  const schedule = () => {
    clearTimeout(timer);
    const next = nextDeadline();
    if (running && Number.isFinite(next))
      timer = setTimeout(
        () => wakeThrough(now()),
        Math.min(2_147_483_647, Math.max(0, next - now()))
      );
    report(running, canStep());
  };
  const wakeThrough = (time: number) => {
    for (const sleeper of [...sleepers]) {
      if (sleeper.at <= time) {
        sleepers.delete(sleeper);
        sleeper.wake();
      }
    }
    schedule();
  };
  const step = () => {
    if (!canStep()) return false;
    elapsed = nextDeadline();
    wakeThrough(elapsed);
    return true;
  };
  const setRunning = (value: boolean) => {
    elapsed = now();
    started = performance.now();
    running = value;
    schedule();
  };
  return {
    clock: {
      ...clock,
      sleep: (duration) =>
        Effect.callback<void>((resume) => {
          const sleeper = {
            at: now() + Duration.toMillis(duration),
            wake: () => resume(Effect.void),
          };
          sleepers.add(sleeper);
          schedule();
          return Effect.sync(() => {
            sleepers.delete(sleeper);
            schedule();
          });
        }),
    } satisfies Clock.Clock,
    step,
    resume: () => setRunning(true),
    command(command: PlaybackCommand) {
      if (command === "toggle") setRunning(!running);
      else if (command === "step") step();
      else if (command === "get-status") report(running, canStep());
    },
    finish() {
      running = false;
      sleepers.clear();
      schedule();
    },
  };
}
