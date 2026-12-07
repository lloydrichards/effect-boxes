import { terminalFor } from "@effect-boxes/storybook/test";
import { expect } from "storybook/test";
import preview from "../../../.storybook/preview";
import program from "../../../app/content/tutorials/select-prompt.mdx?storybook-example=program&as=select-program";

const frameworks = ["React", "Vue", "Svelte"];

const meta = preview.meta({
  render: program,
  args: { initialFramework: "React" },
  argTypes: { initialFramework: { control: "select", options: frameworks } },
  id: "docs-select-prompt",
  title: "Tutorials/Select prompt/Terminal prompt",
});

export const SelectAFramework = meta.story({
  parameters: {
    terminal: {
      label: "Select a framework",
      instructions:
        "Use the arrow keys to choose a framework, Enter to submit, or Ctrl+C to cancel.",
    },
  },
  play: async (context) => {
    const terminal = await terminalFor(context);
    const start = context.args.initialFramework;
    const index = frameworks.indexOf(start);
    const previous = frameworks.at(index - 1) ?? "Svelte";
    const next = frameworks[(index + 1) % frameworks.length] ?? "React";
    const selected = (name: string) =>
      terminal.expectText(new RegExp(`⏵\\s+${name}`));
    await context.step(
      "Navigate in both directions and submit the next framework",
      async () => {
        await selected(start);
        await terminal.press("{ArrowUp}");
        await selected(previous);
        await terminal.press("{ArrowDown}");
        await selected(start);
        await terminal.press("{ArrowDown}");
        await selected(next);
        await terminal.press("{Enter}");
        await terminal.expectRows([
          `✔ Select a framework ${next}`,
          `You chose: ${next.toLowerCase()}`,
        ]);
      }
    );
    await context.step("Restart and cancel with Ctrl+C", async () => {
      await terminal.restart();
      await selected(start);
      await terminal.press("{Control>}c{/Control}");
      await terminal.expectText("Cancelled.");
    });
    await context.step("Restart and leave the terminal with Tab", async () => {
      await terminal.restart();
      await selected(start);
      await terminal.focus();
      await expect(terminal.input).toHaveAccessibleDescription(/arrow keys/);
      await context.userEvent.tab();
      await expect(terminal.input).not.toHaveFocus();
    });
  },
});
