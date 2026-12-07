import { terminalStory } from "@effect-boxes/storybook/terminal";
import { terminalFor } from "@effect-boxes/storybook/test";
import { expect } from "storybook/test";
import preview from "../../../.storybook/preview";
import program from "../../../app/content/guides/using-storybook.mdx?storybook-example=greeting&as=program";

const meta = preview.meta({ title: "Guides/Building with Storybook/Terminal" });

export const TimedGreeting = meta.story({
  ...terminalStory(program, {
    playback: "animation",
    label: "Greeting",
    columns: 20,
    rows: 4,
    instructions: "Enter your name, then step through the two messages.",
  }),
  play: async (context) => {
    const terminal = await terminalFor(context);
    await terminal.expectText("Name:");
    await terminal.paste("Zoë界");
    await terminal.press("{Backspace}{Enter}");
    await terminal.step();
    await terminal.expectRows(["Name: Zoë", "Hello, Zoë!"]);
    await terminal.step();
    await terminal.expectRows(
      ["Name: Zoë", "Hello, Zoë!", "Goodbye!"]
        .map((row) => row.padEnd(20))
        .concat(" ".repeat(20)),
      { exact: true }
    );
    await expect(terminal.screen().cursor).toEqual({ row: 2, column: 8 });
  },
});
