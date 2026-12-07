import { terminalFor } from "@effect-boxes/storybook/test";
import { expect } from "storybook/test";
import preview from "../../../.storybook/preview";
import greeting from "../../../app/content/guides/using-storybook.mdx?storybook-example=greeting&as=prompt-to-program";

const meta = preview.meta({
  title: "Guides/Building with Storybook/Terminal",
  args: { prompt: "Name:" },
  render: greeting,
  parameters: {
    terminal: {
      playback: "animation",
      label: "Greeting",
      rows: 4,
      instructions:
        "Type your name, change the viewport size, then use Step in the Terminal toolbar menu.",
    },
  },
});

export const TimedGreeting = meta.story({
  play: async (context) => {
    const terminal = await terminalFor(context);
    await terminal.paste("Zoë");
    await terminal.resize({ columns: 24, rows: 6 });
    await terminal.paste("界");
    await terminal.press("{Backspace}{Enter}");
    await terminal.step();
    await terminal.expectText("Hello, Zoë!");
    const { rows, cursor } = terminal.screen();
    await terminal.step();
    await terminal.expectRows(
      rows.map((row, index) =>
        index === cursor.row ? "Goodbye!".padEnd(24) : row
      ),
      { exact: true }
    );
    await expect(terminal.screen().cursor).toEqual({
      row: cursor.row,
      column: 8,
    });
    await terminal.resize("canvas");
    await terminal.restart();
  },
});

export const EditAtRightMargin = meta.story({
  tags: ["!dev", "!manifest"],
  play: async (context) => {
    const terminal = await terminalFor(context);
    await terminal.paste("abcdefghijklmn");
    await terminal.press("{Backspace}");
    await terminal.expectRows(["Name: abcdefghijklm"]);

    await terminal.paste("界");
    await terminal.press("{Backspace}X");
    await terminal.expectRows(["Name: abcdefghijklmX"]);
    await terminal.press("{Backspace}");

    await terminal.paste("no界");
    await terminal.expectRows(["Name: abcdefghijklmn", "o界"]);
    await terminal.press("{Backspace}{Backspace}{Backspace}");
    await terminal.expectRows(["Name: abcdefghijklm"]);
    await terminal.press("{Enter}");
    await terminal.step();
    await terminal.expectText("Hello, abcdefghijklm\n!");
  },
});
