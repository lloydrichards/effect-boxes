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
        "Type your name and press Enter. The greeting appears after one second and the farewell after two. Choose Run again to enter another name.",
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
    await terminal.advanceBy(999);
    await terminal.expectRows([`${context.args.prompt} Zoë`]);
    await terminal.advanceBy(1);
    await terminal.expectText("[1000 ms] Hello, Zoë!");
    const { rows, cursor } = terminal.screen();
    await terminal.advanceBy(1000);
    await terminal.expectRows(
      rows.map((row, index) =>
        index === cursor.row ? "[2000 ms] Goodbye!".padEnd(24) : row
      ),
      { exact: true }
    );
    await expect(terminal.screen().cursor).toEqual({
      row: cursor.row,
      column: "[2000 ms] Goodbye!".length,
    });
    await terminal.resize("canvas");
    await terminal.restart();
  },
});

export const ResizeWhileEditing = meta.story({
  tags: ["!dev", "!manifest"],
  play: async (context) => {
    const terminal = await terminalFor(context);
    await terminal.resize({ columns: 40, rows: 6 });
    await terminal.paste("abcdefghijklmnopq");
    await terminal.resize({ columns: 12, rows: 6 });
    await terminal.expectRows(["Name: abcdef", "ghijklmnopq"]);
    await terminal.press("{Backspace}XY");
    await terminal.expectRows(["Name: abcdef", "ghijklmnopXY"]);
    await terminal.resize({ columns: 24, rows: 6 });
    await terminal.press("Z");
    await terminal.expectRows(["Name: abcdefghijklmnopXY", "Z"]);
    await terminal.press("{Enter}");
    await terminal.step();
    await terminal.expectText("[1000 ms] Hello, abcdefg\nhijklmnopXYZ!");
  },
});

export const EditAtRightMargin = meta.story({
  tags: ["!dev", "!manifest"],
  play: async (context) => {
    const terminal = await terminalFor(context);
    await terminal.resize({ columns: 20, rows: 4 });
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
    await terminal.expectText("[1000 ms] Hello, abc\ndefghijklm!");
  },
});
