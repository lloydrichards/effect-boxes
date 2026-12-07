import { terminalFor } from "@effect-boxes/storybook/test";
import { Deferred, Effect, Terminal } from "effect";
import { expect } from "storybook/test";
import preview from "../../.storybook/preview";

const meta = preview.meta({
  title: "Tests/Terminal session",
  tags: ["!dev", "!manifest"],
  parameters: { terminal: { playback: "animation" } },
});

function sessionProbe() {
  const release = Effect.runSync(Deferred.make<void>());
  const events: string[] = [];
  const program = Effect.gen(function* () {
    yield* Effect.acquireRelease(
      Effect.sync(() => events.push("acquired")),
      Effect.fnUntraced(function* () {
        events.push("releasing");
        yield* Deferred.await(release);
        yield* Effect.sleep("1 millis");
        events.push("released");
      })
    );
    const terminal = yield* Terminal.Terminal;
    yield* terminal.display("Ready");
    yield* Effect.never;
  });
  return { program, events, release };
}

export const RestartDuringRelease = meta.story({
  loaders: [() => ({ probe: sessionProbe() })],
  render: (_, { loaded }) => {
    const probe: ReturnType<typeof sessionProbe> = loaded.probe;
    return probe.program;
  },
  play: async (context) => {
    const probe: ReturnType<typeof sessionProbe> = context.loaded.probe;
    const terminal = await terminalFor(context);
    await terminal.expectText("Ready");
    try {
      await terminal.restart();
      await terminal.restart();
      await expect(probe.events).toEqual(["acquired", "releasing"]);
    } finally {
      Effect.runSync(Deferred.succeed(probe.release, undefined));
    }
    await terminal.expectText("Ready");
    await expect(probe.events).toEqual([
      "acquired",
      "releasing",
      "released",
      "acquired",
    ]);
  },
});
