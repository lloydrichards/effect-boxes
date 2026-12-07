import type { Meta, StoryObj } from "@effect-boxes/storybook";
import {
  playbackParameter,
  sendPlaybackCommand,
} from "@effect-boxes/storybook/playback";
import { expect, waitFor } from "storybook/test";
import program from "../app/content/guides/using-cmd.mdx?storybook-example=program";
import { TerminalExample } from "./TerminalExample";

const meta = {
  title: "Docs/Cmd progress",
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
    const expectRows = (rows: string[]) =>
      waitFor(async () => {
        await expect(
          terminal.querySelector("[role=alert]")?.textContent
        ).toBeUndefined();
        await expect(
          Array.from(terminal.querySelectorAll(".xterm-rows > div"), (row) =>
            row.textContent?.trim()
          ).filter(Boolean)
        ).toEqual(rows);
      });
    const initial = ["Downloading...", "Progress: 0%", "Please wait"];

    await step("Step once and replace the three existing rows", async () => {
      await expectRows(initial);
      sendPlaybackCommand(id, "step");
      await expectRows(["Downloading...", "Progress: 100%", "Done!"]);
    });

    await step("Reset to the initial frame", async () => {
      sendPlaybackCommand(id, "reset");
      await expectRows(initial);
    });
  },
};
