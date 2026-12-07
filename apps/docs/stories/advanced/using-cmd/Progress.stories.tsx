import type { Meta, StoryObj } from "@effect-boxes/storybook";
import {
  playbackParameter,
  sendPlaybackCommand,
} from "@effect-boxes/storybook/playback";
import program from "../../../app/content/guides/using-cmd.mdx?storybook-example=progress&as=program";
import { expectTerminalRows } from "../../support/terminal-rows";
import { TerminalExample } from "../../TerminalExample";

const meta = {
  id: "docs-cmd-progress",
  title: "Advanced/Using Cmd/Line updates",
  parameters: { [playbackParameter]: "animation" },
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
} satisfies Meta;

export default meta;

export const RedrawProgress: StoryObj<typeof meta> = {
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
