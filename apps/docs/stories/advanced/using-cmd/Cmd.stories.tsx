import type { Meta, StoryObj } from "@effect-boxes/storybook";
import {
  playbackParameter,
  sendPlaybackCommand,
} from "@effect-boxes/storybook/playback";
import screenProgram from "../../../app/content/guides/using-cmd.mdx?storybook-example=alternate&as=program";
import program from "../../../app/content/guides/using-cmd.mdx?storybook-example=progress&as=program";
import { expectTerminalRows } from "../../support/terminal-rows";
import { TerminalExample } from "../../TerminalExample";

const meta = {
  id: "docs-cmd-progress",
  title: "Advanced/Using Cmd/Terminal",
  parameters: { [playbackParameter]: "animation" },
} satisfies Meta;

export default meta;

export const RedrawProgress: StoryObj<typeof meta> = {
  render: (_, { id }) => (
    <TerminalExample
      key={id}
      storyId={id}
      kind="animation"
      label="Progress terminal"
      instructions="Open Playback to play, step through, or reset the progress display."
      program={program}
    />
  ),
  play: async ({ canvas, id, step }) => {
    const terminal = canvas.getByRole("region", { name: "Progress terminal" });
    const initial = ["Downloading...", "Progress: 0%", "Please wait"];

    await step("Step once and replace the three existing rows", async () => {
      await expectTerminalRows(terminal, initial);
      sendPlaybackCommand(id, "step");
      await expectTerminalRows(terminal, [
        "Downloading...",
        "Progress: 100%",
        "Done!",
      ]);
    });

    await step("Reset to the initial frame", async () => {
      sendPlaybackCommand(id, "reset");
      await expectTerminalRows(terminal, initial);
    });
  },
};

const label = "Alternate screen terminal";
const mainScreen = "Main screen contents";

export const RestoreTheMainScreen: StoryObj<typeof meta> = {
  render: (_, { id }) => (
    <TerminalExample
      key={id}
      storyId={id}
      kind="animation"
      label={label}
      instructions="Step to finish the full-screen session and return to the previous screen."
      program={screenProgram}
      initialOutput={mainScreen}
    />
  ),
  play: async ({ canvas, id, step }) => {
    const terminal = canvas.getByRole("region", { name: label });

    await step("Show the status on the alternate screen", async () => {
      await expectTerminalRows(terminal, ["Status: running"]);
    });
    await step(
      "Step out of the session and restore the main screen",
      async () => {
        sendPlaybackCommand(id, "step");
        await expectTerminalRows(terminal, [mainScreen]);
      }
    );
    await step("Reset to the alternate screen", async () => {
      sendPlaybackCommand(id, "reset");
      await expectTerminalRows(terminal, ["Status: running"]);
    });
  },
};
