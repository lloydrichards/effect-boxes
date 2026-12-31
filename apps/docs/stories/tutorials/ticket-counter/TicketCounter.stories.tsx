import { terminalFor } from "@effect-boxes/storybook/test";
import { expect } from "storybook/test";
import preview from "../../../.storybook/preview";
import program from "../../../app/content/tutorials/ticket-counter.mdx?storybook-example=counter&as=program";

const meta = preview.meta({
  title: "Tutorials/Ticket counter/Terminal",
  render: () => program,
  parameters: {
    terminal: {
      label: "Ticket counter",
      instructions:
        "Use ↑ and ↓ to change the passenger count. Press Enter to confirm.",
    },
  },
});

export const ConfirmTwoPassengers = meta.story({
  play: async (context) => {
    const terminal = await terminalFor(context);
    try {
      await terminal.resize({ columns: 60, rows: 4 });
      await terminal.expectText("↑ Add");
      await terminal.expectText("Passengers  1");
      await terminal.press("{ArrowDown}{ArrowUp}");
      await terminal.expectText("Passengers  2");
      await terminal.press("{ArrowUp}");
      await terminal.expectText("Passengers  3");
      await terminal.resize({ columns: 32, rows: 4 });
      await terminal.expectText("↑ ↓ Change");
      await expect(terminal.screen().rows[1]?.trimEnd()).toBe("Passengers  3");
      await terminal.press("{ArrowDown}");
      await terminal.expectText("Passengers  2");
      await terminal.press("{Enter}");
      await terminal.expectText("Confirmed for 2");
      await expect(terminal.screen().buffer).toBe("normal");
      await terminal.restart();
      await terminal.expectText("Passengers  1");
    } finally {
      await terminal.resize("canvas");
    }
  },
});
