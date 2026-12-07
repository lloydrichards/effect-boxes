import { terminalFor } from "@effect-boxes/storybook/test";
import preview from "../../../.storybook/preview";
import screenProgram from "../../../app/content/guides/using-cmd.mdx?storybook-example=alternate&as=program";
import program from "../../../app/content/guides/using-cmd.mdx?storybook-example=progress&as=progress-program";

const meta = preview.meta({
  id: "docs-cmd-progress",
  parameters: { terminal: { playback: "animation" } },
  title: "Advanced/Using Cmd/Terminal",
});

export const RedrawProgress = meta
  .type<{ args: Parameters<typeof program>[0] }>()
  .story({
    args: { startingPercent: 0 },
    argTypes: {
      startingPercent: { control: { type: "range", min: 0, max: 99, step: 1 } },
    },
    render: program,
    parameters: {
      terminal: {
        label: "Progress terminal",
        instructions:
          "The download runs automatically. Use Pause to inspect a frame or Run again to replay.",
      },
    },
    play: async (context) => {
      const terminal = await terminalFor(context);
      const initial = [
        "Downloading...",
        `Progress: ${context.args.startingPercent}%`,
        "Please wait",
      ];
      await context.step(
        "Step once and replace the three existing rows",
        async () => {
          await terminal.expectRows(initial);
          await terminal.step();
          await terminal.expectRows([
            "Downloading...",
            "Progress: 100%",
            "Done!",
          ]);
        }
      );
      await context.step("Reset to the initial frame", async () => {
        await terminal.restart();
        await terminal.expectRows(initial);
      });
    },
  });

const mainScreen = "Main screen contents";
export const RestoreTheMainScreen = meta.story({
  render: () => screenProgram,
  parameters: {
    terminal: {
      label: "Alternate screen terminal",
      instructions:
        "When the session finishes, the terminal restores the previous screen. Choose Run again to replay it.",
      initialOutput: mainScreen,
    },
  },
  play: async (context) => {
    const terminal = await terminalFor(context);
    await context.step(
      "Finish the session and restore the main screen",
      async () => {
        await terminal.expectRows(["Status: running"]);
        await terminal.step();
        await terminal.expectRows([mainScreen]);
      }
    );
    await context.step("Reset to the alternate screen", async () => {
      await terminal.restart();
      await terminal.expectRows(["Status: running"]);
    });
  },
});
