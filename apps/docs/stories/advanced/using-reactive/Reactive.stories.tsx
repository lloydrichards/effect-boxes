import type { Meta, StoryObj } from "@effect-boxes/storybook";
import {
  playbackParameter,
  sendPlaybackCommand,
} from "@effect-boxes/storybook/playback";
import after from "../../../app/content/guides/using-reactive.mdx?storybook-example=after&as=text";
import before from "../../../app/content/guides/using-reactive.mdx?storybook-example=before&as=text";
import bounds from "../../../app/content/guides/using-reactive.mdx?storybook-example=bounds&as=text";
import program from "../../../app/content/guides/using-reactive.mdx?storybook-example=menu&as=program";
import styled from "../../../app/content/guides/using-reactive.mdx?storybook-example=styled&as=text";
import { AnsiPreview } from "../../support/StaticPreviews";
import { expectTerminalRows } from "../../support/terminal-rows";
import { TerminalExample } from "../../TerminalExample";

const meta = {
  id: "advanced-using-reactive",
  title: "Advanced/Using Reactive/Tracked regions",
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

const menuLabel = "Targeted update terminal";
const mainScreen = "Main screen contents";

export const TrackAStyledRegion: Story = {
  render: () => (
    <>
      <AnsiPreview input={styled} label="Tracked status" />
      <AnsiPreview input={bounds} label="Status bounds after layout" />
    </>
  ),
};

export const CompareMenuFrames: Story = {
  render: () => (
    <>
      <AnsiPreview input={before} label="Menu before selection" />
      <AnsiPreview input={after} label="Menu after selecting Edit" />
    </>
  ),
};

export const UpdateOnlyTheEditRow: Story = {
  parameters: { [playbackParameter]: "animation" },
  render: (_, { id }) => (
    <TerminalExample
      key={id}
      storyId={id}
      kind="animation"
      label={menuLabel}
      instructions="Step once to select Edit and again to restore the main screen."
      program={program}
      initialOutput={mainScreen}
    />
  ),
  play: async ({ canvas, id, step }) => {
    const terminal = canvas.getByRole("region", { name: menuLabel });
    const initial = ["  File", "  Edit", "  View"];

    await step("Update the Edit row in place", async () => {
      await expectTerminalRows(terminal, initial);
      sendPlaybackCommand(id, "step");
      await expectTerminalRows(terminal, ["  File", "> Edit", "  View"]);
    });
    await step("Finish the update and restore the main screen", async () => {
      sendPlaybackCommand(id, "step");
      await expectTerminalRows(terminal, [mainScreen]);
    });
    await step("Reset to the original menu", async () => {
      sendPlaybackCommand(id, "reset");
      await expectTerminalRows(terminal, initial);
    });
  },
};
