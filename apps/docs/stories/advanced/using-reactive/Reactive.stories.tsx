import { terminalFor } from "@effect-boxes/storybook/test";
import preview from "../../../.storybook/preview";
import after from "../../../app/content/guides/using-reactive.mdx?storybook-example=after&as=text";
import before from "../../../app/content/guides/using-reactive.mdx?storybook-example=before&as=text";
import bounds from "../../../app/content/guides/using-reactive.mdx?storybook-example=bounds&as=text";
import program from "../../../app/content/guides/using-reactive.mdx?storybook-example=menu&as=program";
import styled from "../../../app/content/guides/using-reactive.mdx?storybook-example=styled&as=text";
import { AnsiPreview } from "../../support/StaticPreviews";

const meta = preview.meta({
  id: "advanced-using-reactive",
  title: "Advanced/Using Reactive/Tracked regions",
});

const menuLabel = "Targeted update terminal";
const mainScreen = "Main screen contents";

export const TrackAStyledRegion = meta.story({
  render: () => (
    <>
      <AnsiPreview input={styled} label="Tracked status" />
      <AnsiPreview input={bounds} label="Status bounds after layout" />
    </>
  ),
});

export const CompareMenuFrames = meta.story({
  render: () => (
    <>
      <AnsiPreview input={before} label="Menu before selection" />
      <AnsiPreview input={after} label="Menu after selecting Edit" />
    </>
  ),
});

export const UpdateOnlyTheEditRow = meta.story({
  render: () => program,
  parameters: {
    terminal: {
      playback: "animation",
      label: menuLabel,
      initialOutput: mainScreen,
      instructions:
        "Watch the selection move to Edit and the main screen return. Use Pause to stop on a frame or Run again to replay.",
    },
  },
  play: async (context) => {
    const terminal = await terminalFor(context);
    const initial = ["  File", "  Edit", "  View"];

    await context.step("Update the Edit row in place", async () => {
      await terminal.expectRows(initial);
      await terminal.step();
      await terminal.expectRows(["  File", "> Edit", "  View"]);
    });
    await context.step(
      "Finish the update and restore the main screen",
      async () => {
        await terminal.step();
        await terminal.expectRows([mainScreen]);
      }
    );
    await context.step("Reset to the original menu", async () => {
      await terminal.restart();
      await terminal.expectRows(initial);
    });
  },
});
