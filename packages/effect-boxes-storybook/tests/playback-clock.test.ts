import { Clock, Effect, Fiber, Schedule, Scheduler } from "effect";
import { describe, expect, it, vi } from "vitest";
import { playbackClock } from "../src/internal/playback-clock.js";

const paused = () =>
  playbackClock(
    false,
    () => {},
    () => undefined
  );

describe("animation playback", () => {
  it("runs each scheduled tick at its deadline across one advance", async () => {
    const playback = paused();
    const ticks: Array<[number, bigint, bigint]> = [];
    const tick = Effect.gen(function* () {
      yield* Effect.yieldNow;
      ticks.push([
        yield* Clock.currentTimeMillis,
        yield* Clock.currentTimeNanos,
        yield* Clock.monotonicTimeNanos,
      ]);
    });
    const fiber = Effect.runFork(
      tick.pipe(
        Effect.repeat({ schedule: Schedule.fixed(200), times: 3 }),
        Effect.provideService(Clock.Clock, playback.clock),
        Effect.provideService(Scheduler.Scheduler, playback.scheduler)
      )
    );
    await playback.advanceBy(650);
    await Effect.runPromise(Fiber.join(fiber));
    expect(ticks).toEqual(
      [0, 200, 400, 600].map((ms) => [
        ms,
        BigInt(ms) * 1_000_000n,
        BigInt(ms) * 1_000_000n,
      ])
    );
    expect(playback.clock.currentTimeMillisUnsafe()).toBe(650);
  });

  it("keeps Promise continuations at the deadline that woke them", async () => {
    const playback = paused();
    const ticks: number[] = [];
    const fiber = Effect.runFork(
      Effect.gen(function* () {
        yield* Effect.sleep(100);
        yield* Effect.promise(async () => {
          await Promise.resolve();
        });
        ticks.push(yield* Clock.currentTimeMillis);
        yield* Effect.sleep(100);
        ticks.push(yield* Clock.currentTimeMillis);
      }).pipe(
        Effect.provideService(Clock.Clock, playback.clock),
        Effect.provideService(Scheduler.Scheduler, playback.scheduler)
      )
    );
    try {
      await playback.advanceBy(200);
      expect(ticks).toEqual([100, 200]);
    } finally {
      await Effect.runPromise(Fiber.interrupt(fiber));
    }
  });

  it("lets a session close while an awakened fiber is still yielding", async () => {
    const playback = paused();
    let started = false;
    const fiber = Effect.runFork(
      Effect.gen(function* () {
        yield* Effect.sleep(1);
        started = true;
        return yield* Effect.forever(Effect.yieldNow);
      }).pipe(
        Effect.provideService(Clock.Clock, playback.clock),
        Effect.provideService(Scheduler.Scheduler, playback.scheduler)
      )
    );
    const advance = playback.advanceBy(100);
    try {
      await vi.waitFor(() => expect(started).toBe(true));
      playback.close();
      await expect(advance).rejects.toThrow("session ended");
    } finally {
      await Effect.runPromise(Fiber.interrupt(fiber));
      playback.finish();
    }
  });

  it("accumulates normal-speed playback and freezes all reads on pause and completion", async () => {
    vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout"] });
    try {
      const playback = paused();
      await playback.advanceBy(100);
      playback.command("toggle");
      vi.advanceTimersByTime(25);
      expect(playback.clock.currentTimeMillisUnsafe()).toBe(125);
      await expect(playback.advanceBy(10)).rejects.toThrow("paused");
      playback.command("toggle");
      vi.advanceTimersByTime(500);
      expect(playback.clock.monotonicTimeNanosUnsafe()).toBe(125_000_000n);
      playback.command("toggle");
      vi.advanceTimersByTime(20);
      playback.finish();
      vi.advanceTimersByTime(100);
      expect(playback.clock.currentTimeNanosUnsafe()).toBe(145_000_000n);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not change time for invalid increments or wake interrupted sleeps", async () => {
    const playback = paused();
    let woke = false;
    const fiber = Effect.runFork(
      Effect.sleep(200).pipe(
        Effect.andThen(
          Effect.sync(() => {
            woke = true;
          })
        ),
        Effect.provideService(Clock.Clock, playback.clock),
        Effect.provideService(Scheduler.Scheduler, playback.scheduler)
      )
    );
    await playback.advanceBy(199);
    for (const increment of [-1, 0.5, Infinity, NaN])
      await expect(playback.advanceBy(increment)).rejects.toThrow(RangeError);
    expect(playback.clock.currentTimeMillisUnsafe()).toBe(199);
    await Effect.runPromise(Fiber.interrupt(fiber));
    await playback.advanceBy(1);
    expect(woke).toBe(false);
    expect(playback.step()).toBe(false);
  });
});
