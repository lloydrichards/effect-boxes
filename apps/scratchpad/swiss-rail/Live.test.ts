import { Effect, Fiber } from "effect";
import { expect, it } from "vitest";
import { makeLive } from "./Live.ts";
import { recordedAnchor } from "./Recorded.ts";

it("aborts fetch on fiber interruption", async () => {
  const started = Promise.withResolvers<AbortSignal>();
  const live = makeLive(
    (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => reject(new Error("Aborted")), {
          once: true,
        });
        started.resolve(signal);
      })
  );
  const fiber = Effect.runFork(live.search(6, recordedAnchor));
  const signal = await started.promise;
  await Effect.runPromise(Fiber.interrupt(fiber));
  expect(signal.aborted).toBe(true);
});

it("keeps the original cause and distinguishes transport, JSON and schema failures", async () => {
  const offline = new Error("disconnected");
  const failure = await Effect.runPromise(
    Effect.flip(
      makeLive(() => Promise.reject(offline)).search(6, recordedAnchor)
    )
  );
  expect(failure).toMatchObject({ reason: "Transport", cause: offline });
  const broken = makeLive(async () => new Response("{"));
  const json = await Effect.runPromise(
    Effect.flip(broken.search(6, recordedAnchor))
  );
  expect(json.reason).toBe("Decode");
  expect(json.cause).toBeInstanceOf(SyntaxError);
  const malformed = makeLive(async () => Response.json({ connections: null }));
  const schema = await Effect.runPromise(
    Effect.flip(malformed.search(6, recordedAnchor))
  );
  expect(schema.reason).toBe("InvalidData");
  expect(schema.cause).toBeInstanceOf(Error);
});
