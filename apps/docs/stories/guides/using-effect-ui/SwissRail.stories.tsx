import { terminalFor } from "@effect-boxes/storybook/test";
import { Effect, Terminal } from "effect";
import { isCancellation } from "@repo/swiss-rail/cancellation";
import { runRail } from "@repo/swiss-rail/Rail";
import preview from "../../../.storybook/preview";

const meta = preview.meta({
  title: "Guides/Using Effect UI/Swiss Rail",
  render: () =>
    Effect.gen(function* () {
      const terminal = yield* Terminal.Terminal;
      const summary = yield* runRail().pipe(
        Effect.as("Journey planner closed."),
        Effect.catchCauseIf(isCancellation, () => Effect.succeed("Cancelled."))
      );
      yield* terminal.display(summary);
    }),
  parameters: {
    terminal: {
      label: "Swiss Rail",
      rows: 28,
      instructions:
        "Press Enter to find live departures or use ↑ and ↓ to edit a station. S swaps the route. Escape goes back and Q quits.",
    },
  },
});

export const Explorer = meta.story({});

export const Walkthrough = meta.story({
  play: async (context) => {
    const terminal = await terminalFor(context);
    await terminal.expectText("Choose a route");
    await terminal.press("s");
    await terminal.expectText("From  Grindelwald");
    await terminal.expectText("To    Zürich HB");

    await terminal.restart();
    await terminal.expectText("From  Zürich HB");
  },
});
