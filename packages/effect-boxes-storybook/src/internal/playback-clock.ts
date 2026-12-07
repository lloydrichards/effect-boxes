import { type Clock, Duration, Effect, Scheduler } from "effect";
import type { PlaybackCommand, PlaybackTime } from "./playback-events.js";

/** One timeline for the program's clock reads, scheduled work, and playback controls. */
export function playbackClock(
  playing: boolean,
  report: (running: boolean, canStep: boolean, time: PlaybackTime) => void,
  pendingOutput: () => Promise<void> | undefined
) {
  const sleepers = new Set<{ at: number; wake: () => void }>();
  // Wait for runnable fibers to suspend at each deadline. Use normal scheduler
  // turns so a busy program still yields the browser to Pause, Reset, and navigation.
  const base = new Scheduler.MixedScheduler();
  let batches = 0;
  let onIdle: (() => void) | undefined;
  const batchDone = () => {
    if (--batches === 0) onIdle?.();
  };
  const scheduler = new Scheduler.MixedScheduler("async", (task) => {
    batches++;
    const cancel = base.setImmediate(() => {
      try {
        task();
      } finally {
        batchDone();
      }
    });
    return () => {
      cancel();
      batchDone();
    };
  });
  let closed = false;
  let running = playing;
  let advancing = false;
  let finished = false;
  let elapsed = 0;
  let started = performance.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const now = () => elapsed + (running ? performance.now() - started : 0);
  const millis = () => Math.floor(now());
  const nanos = () => {
    const time = now();
    return (
      BigInt(Math.floor(time)) * 1_000_000n +
      BigInt(Math.floor((time % 1) * 1e6))
    );
  };
  const nextDeadline = () => {
    let next = Infinity;
    for (const sleeper of sleepers) next = Math.min(next, sleeper.at);
    return next;
  };
  const canAdvance = () => !running && !advancing && !finished;
  const canStep = () => canAdvance() && Number.isFinite(nextDeadline());
  const notify = () =>
    report(running, canStep(), {
      elapsed: millis(),
      finished,
      canAdvance: canAdvance(),
      advancing,
    });
  const schedule = () => {
    clearTimeout(timer);
    const next = nextDeadline();
    if (running && Number.isFinite(next))
      timer = setTimeout(
        () => wakeThrough(now()),
        Math.min(2_147_483_647, Math.max(0, next - now()))
      );
    if (!advancing) notify();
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
    elapsed = Math.max(elapsed, nextDeadline());
    wakeThrough(elapsed);
    return true;
  };
  const setRunning = (value: boolean) => {
    elapsed = now();
    started = performance.now();
    running = value;
    schedule();
  };
  // Terminal.display completes after xterm parses its write. A redraw can be
  // followed immediately by another sleep at the same virtual instant.
  const settle = async () => {
    while (!closed) {
      const work =
        batches > 0
          ? new Promise<void>((resolve) => {
              onIdle = resolve;
            })
          : pendingOutput();
      if (!work) return;
      await work;
    }
  };
  const advanceBy = async (milliseconds: number) => {
    if (
      !Number.isSafeInteger(milliseconds) ||
      milliseconds < 0 ||
      elapsed + milliseconds > Number.MAX_SAFE_INTEGER
    )
      throw new RangeError(
        "Advance requires a non-negative whole number of milliseconds within the clock range"
      );
    if (!canAdvance())
      throw new Error("Advance requires a paused, active animation");
    advancing = true;
    notify();
    try {
      const target = elapsed + milliseconds;
      await settle();
      let next = nextDeadline();
      let yieldAt = performance.now() + 16;
      while (!closed && next <= target) {
        elapsed = Math.max(elapsed, next);
        wakeThrough(next);
        await settle();
        // Keep Reset and navigation responsive during long sequences of ticks.
        if (performance.now() >= yieldAt) {
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
          yieldAt = performance.now() + 16;
        }
        next = nextDeadline();
      }
      if (closed) throw new Error("The terminal session ended during advance");
      elapsed = target;
    } finally {
      advancing = false;
      notify();
    }
  };
  return {
    scheduler,
    isRunning: () => running,
    play() {
      if (!running && !closed && !finished) setRunning(true);
    },
    clock: {
      currentTimeMillisUnsafe: millis,
      currentTimeMillis: Effect.sync(millis),
      currentTimeNanosUnsafe: nanos,
      currentTimeNanos: Effect.sync(nanos),
      monotonicTimeNanosUnsafe: nanos,
      monotonicTimeNanos: Effect.sync(nanos),
      sleep: (duration) =>
        Effect.callback<void>((resume) => {
          const sleeper = {
            at: now() + Math.max(0, Duration.toMillis(duration)),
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
    advanceBy,
    canAdvance,
    step,
    close() {
      closed = true;
      onIdle?.();
      setRunning(true);
    },
    command(command: PlaybackCommand) {
      if (command === "toggle" && !advancing) setRunning(!running);
      else if (command === "step") step();
      else if (command === "get-status") notify();
    },
    finish() {
      elapsed = now();
      running = false;
      finished = true;
      sleepers.clear();
      schedule();
    },
  };
}
