import { BoxPreview, type Meta, type StoryObj } from "@effect-boxes/storybook";
import { expect, within } from "storybook/test";
import unicodeCells from "../../../app/content/architecture.mdx?storybook-example=unicodeCells&as=box";

const meta = {
  id: "start-here-architecture-unicode",
  title: "Start here/Architecture/Cell widths",
} satisfies Meta;

export default meta;

export const TerminalCellWidths: StoryObj<typeof meta> = {
  render: () => <BoxPreview box={unicodeCells} label="Terminal cell widths" />,
  play: async ({ canvas, step }) => {
    const preview = canvas.getByRole("region", {
      name: "Terminal cell widths",
    });
    const cells = within(preview);
    const cellWidth = (text: string) =>
      cells.getByText(text, { exact: true }).getBoundingClientRect().width;

    await step(
      "Allow one cell for a combining letter and two for wide glyphs",
      async () => {
        const document = preview.ownerDocument;
        await document.fonts.ready;

        const combining = cells.getByText("e\u0301", { exact: true });
        const ascii = combining.nextSibling;
        if (!ascii?.textContent?.startsWith(":")) {
          throw new Error("Expected a colon after the combining-letter sample");
        }
        const colon = document.createRange();
        colon.setStart(ascii, 0);
        colon.setEnd(ascii, 1);
        const singleCell = colon.getBoundingClientRect().width;

        await expect(singleCell).toBeGreaterThan(0);
        await expect(combining.getBoundingClientRect().width).toBeCloseTo(
          singleCell,
          0
        );
        for (const wideGlyph of ["你", "好", "👩‍💻"]) {
          await expect(cellWidth(wideGlyph)).toBeCloseTo(singleCell * 2, 0);
        }
      }
    );
  },
};
