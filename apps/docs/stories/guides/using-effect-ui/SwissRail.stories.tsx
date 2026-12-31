import { terminalFor } from "@effect-boxes/storybook/test";
import { Effect, Terminal } from "effect";
import { expect } from "storybook/test";
import { isCancellation } from "../../../../scratchpad/swiss-rail/cancellation";
import { runRail } from "../../../../scratchpad/swiss-rail/Rail";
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
        "Press P to pin the 18:32, then → to allow seven minutes per change. Use ↑ and ↓ to select a journey, B for coaches, Enter for transfers, Escape to go back and Q to quit.",
    },
  },
});

export const Explorer = meta.story({});

export const Walkthrough = meta.story({
  play: async (context) => {
    const terminal = await terminalFor(context);
    const wide = { columns: 96, rows: 28 };
    const compact = { columns: 40, rows: 24 };
    try {
      await terminal.resize(wide);
      await terminal.expectText("Recorded");
      await terminal.expectText("18:32");
      await expect(terminal.screen().buffer).toBe("alternate");

      await context.step("Allow one extra minute per transfer", async () => {
        await terminal.press("p");
        await terminal.expectText("Pinned");
        await terminal.press("{ArrowRight}");
        await terminal.expectText("7 min minimum");
        await terminal.expectText("21:10");
        await terminal.expectText("22:40");
        await terminal.expectText("90 min");
        await terminal.resize(compact);
        await terminal.expectText("90 min");
      });

      await context.step(
        "Find second-class bike coaches on the pinned train",
        async () => {
          await terminal.press("{ArrowUp}b");
          await terminal.expectText("6 of 16");
          await terminal.press("1");
          await terminal.expectText("C + A");
          await terminal.press("2");
          await terminal.resize(wide);
          await terminal.expectText("2nd class with bike facilities");
          await terminal.expectText("Matching coaches in D + B");
          await terminal.press("{Escape}");
          await terminal.expectText("90 min");
        }
      );

      await context.step(
        "Keep the Interlaken Ost transfer selected across resizes",
        async () => {
          await terminal.press("{Enter}{ArrowDown}");
          await terminal.expectText("Interlaken Ost");
          await terminal.expectText("20:34");
          await terminal.expectText("2B");
          await terminal.resize(compact);
          await terminal.expectText("2B");
          await terminal.resize({ columns: 40, rows: 10 });
          await terminal.expectText("2B");
          await terminal.resize(wide);
          await terminal.expectText("20:34");
          await terminal.press("{Enter}");
          await terminal.expectText("Zweilütschinen");
          await terminal.press("{Escape}");
          await terminal.expectText("2B");
        }
      );

      await context.step(
        "Restore the screen on quit and cancellation",
        async () => {
          await terminal.press("q");
          await terminal.expectText("Journey planner closed.");
          await expect(terminal.screen().buffer).toBe("normal");
          await terminal.restart();
          await terminal.expectText("18:32");
          await terminal.focus();
          await context.userEvent.tab();
          await expect(terminal.input).not.toHaveFocus();
          await terminal.press("{Control>}c{/Control}");
          await terminal.expectText("Cancelled.");
          await expect(terminal.screen().buffer).toBe("normal");
          await terminal.restart();
          await terminal.expectText("18:32");
        }
      );
    } finally {
      await terminal.resize("canvas");
      await terminal.focus();
    }
  },
});
