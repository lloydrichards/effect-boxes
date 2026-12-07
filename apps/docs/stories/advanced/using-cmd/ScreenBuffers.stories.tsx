import type { Meta, StoryObj } from "@effect-boxes/storybook";
import {
  playbackParameter,
  sendPlaybackCommand,
} from "@effect-boxes/storybook/playback";
import program from "../../../app/content/guides/using-cmd.mdx?storybook-example=alternate&as=program";
import { expectTerminalRows } from "../../support/terminal-rows";
import { TerminalExample } from "../../TerminalExample";

const label = "Alternate screen terminal";
const mainScreen = "Main screen contents";

const meta = {
  title: "Advanced/Using Cmd/Screen buffers",
  parameters: { [playbackParameter]: "animation" },
  render: (_, { id }) => (
    <TerminalExample
      key={id}
      storyId={id}
      kind="animation"
      label={label}
      instructions="Step to finish the full-screen session and return to the previous screen."
      program={program}
      initialOutput={mainScreen}
    />
  ),
} satisfies Meta;

export default meta;

export const RestoreTheMainScreen: StoryObj<typeof meta> = {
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
