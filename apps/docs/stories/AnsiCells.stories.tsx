import type { Meta, StoryObj } from "@effect-boxes/storybook";
import { expect } from "storybook/test";
import { AnsiCellsExample } from "./BoxPreviewExample";

const meta = {
  title: "Terminal/ANSI cells",
  component: AnsiCellsExample,
} satisfies Meta<typeof AnsiCellsExample>;

export default meta;

export const ColorsAndBlocks: StoryObj<typeof meta> = {
  play: async ({ canvas }) => {
    const terminal = canvas.getByRole("region", { name: "Box output" });
    const dark = matchMedia("(prefers-color-scheme: dark)").matches;
    await expect(
      canvas.getByText("Black foreground", { exact: true })
    ).toHaveStyle({
      color: dark ? "rgb(168, 180, 196)" : "rgb(48, 56, 66)",
    });
    await expect(
      canvas.getByText("Black background", { exact: true })
    ).toHaveStyle({
      backgroundColor: "rgb(48, 56, 66)",
    });

    await expect(canvas.getByText("界", { exact: true })).toHaveStyle({
      textDecorationLine: "underline",
    });

    const cells = terminal.querySelectorAll(".terminal-cell");
    await expect(cells).toHaveLength(5);
    for (const cell of cells) {
      await expect(cell).toHaveStyle({ clipPath: "inset(0px)" });
    }
  },
};
