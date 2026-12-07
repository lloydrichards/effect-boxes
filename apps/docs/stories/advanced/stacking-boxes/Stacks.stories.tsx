import { expect } from "storybook/test";
import preview from "../../../.storybook/preview";
import centered from "../../../app/content/guides/stacking-boxes.mdx?storybook-example=centered&as=text";
import clipped from "../../../app/content/guides/stacking-boxes.mdx?storybook-example=clipped&as=text";
import encodings from "../../../app/content/guides/stacking-boxes.mdx?storybook-example=encodings&as=text";
import layerOrder from "../../../app/content/guides/stacking-boxes.mdx?storybook-example=layerOrder&as=text";
import opaque from "../../../app/content/guides/stacking-boxes.mdx?storybook-example=opaque&as=text";
import positions from "../../../app/content/guides/stacking-boxes.mdx?storybook-example=positions&as=text";
import threeBoxes from "../../../app/content/guides/stacking-boxes.mdx?storybook-example=threeBoxes&as=text";
import { AnsiPreview } from "../../support/StaticPreviews";

const meta = preview.meta({
  id: "advanced-render-overlapping-boxes",
  title: "Advanced/Render overlapping boxes/Stack preview",
  component: AnsiPreview,
});

export const ThreeBorderedBoxes = meta.story({
  args: { input: threeBoxes, label: "Boxes side by side and overlapping" },
});

export const ChangeLayerOrder = meta.story({
  args: { input: layerOrder, label: "A and B in front" },
});

export const CenteredPopup = meta.story({
  args: { input: centered, label: "Centered popup over the viewport" },
});

export const OpaquePopup = meta.story({
  args: { input: opaque, label: "Opaque popup over the viewport" },
  play: async ({ canvas }) => {
    const preview = canvas.getByRole("region", {
      name: "Opaque popup over the viewport",
    });
    const rows = preview.querySelector("pre")?.textContent?.split("\n");
    await expect(rows?.[0]).toBe("·".repeat(24));
    await expect(rows?.slice(3, 5)).toEqual([
      "·····│            │·····",
      "·····│            │·····",
    ]);

    const blankPopupRow = [...preview.querySelectorAll("span")]
      .reverse()
      .find((element) => element.textContent === "│            │");
    if (!blankPopupRow) throw new Error("The popup blank row is missing");
    await expect(getComputedStyle(blankPopupRow).backgroundColor).toBe(
      "rgb(21, 94, 85)"
    );
  },
});

export const ClippedAtTheViewportEdge = meta.story({
  args: { input: clipped, label: "Popup clipped at the right edge" },
  play: async ({ canvas }) => {
    const preview = canvas.getByRole("region", {
      name: "Popup clipped at the right edge",
    });
    const rows = preview.querySelector("pre")?.textContent?.split("\n");
    await expect(rows?.map((row) => row.length)).toEqual([
      24, 24, 24, 24, 24, 24, 24,
    ]);
    await expect(rows?.[2]).toBe("··············│Right edg");
  },
});

export const QueryAResolvedRegion = meta.story({
  args: { input: positions, label: "Visible fragments and hit tests" },
});

export const EncodeOneSnapshot = meta.story({
  args: { input: encodings, label: "Plain and ANSI encodings of one frame" },
});
