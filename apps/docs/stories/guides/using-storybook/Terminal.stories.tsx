import { terminalFor } from "@effect-boxes/storybook/test";
import { expect } from "storybook/test";
import preview from "../../../.storybook/preview";
import greeting from "../../../app/content/guides/using-storybook.mdx?storybook-example=greeting&as=prompt-to-program";

const meta = preview.type<{ args: { prompt: string } }>().meta({
  title: "Guides/Building with Storybook/Terminal",
  args: { prompt: "Name:" },
  render: ({ prompt }) => greeting(prompt),
  parameters: {
    terminal: {
      playback: "animation",
      label: "Greeting",
      columns: 20,
      rows: 4,
      instructions: "Enter your name, then step through the two messages.",
    },
  },
});

export const TimedGreeting = meta.story({
  play: async (context) => {
    const prompt = context.args.prompt;
    const terminal = await terminalFor(context);
    await terminal.expectText(prompt);
    await terminal.paste("Zoë界");
    await terminal.press("{Backspace}{Enter}");
    await terminal.step();
    await terminal.expectRows([`${prompt} Zoë`, "Hello, Zoë!"]);
    await terminal.step();
    await terminal.expectRows(
      [`${prompt} Zoë`, "Hello, Zoë!", "Goodbye!"]
        .map((row) => row.padEnd(20))
        .concat(" ".repeat(20)),
      { exact: true }
    );
    await expect(terminal.screen().cursor).toEqual({ row: 2, column: 8 });
    await terminal.restart();
    await terminal.expectText(prompt);
  },
});
