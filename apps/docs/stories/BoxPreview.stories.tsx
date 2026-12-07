import type { Meta, StoryObj } from "@effect-boxes/storybook";
import * as Box from "effect-boxes/Box";
import { expect } from "storybook/test";
import { BoxPreviewExample } from "./BoxPreviewExample";

const meta = {
  title: "Terminal/Box preview",
  component: BoxPreviewExample,
  args: { columns: 36, message: "Build complete", bordered: true },
  argTypes: {
    columns: { control: { type: "number", min: 20, max: 100, step: 1 } },
    message: { control: "text" },
    bordered: { control: "boolean" },
  },
} satisfies Meta<typeof BoxPreviewExample>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Narrow: Story = {
  args: { columns: 20, message: "Build completed successfully" },
  play: async ({ args, canvas }) => {
    const terminal = canvas.getByRole("region", { name: "Box output" });
    const lines = terminal.textContent?.split("\n") ?? [];
    const [firstLine] = Box.renderPlainSync(
      Box.alignHoriz(
        Box.text(args.message),
        Box.left,
        args.bordered ? args.columns - 4 : args.columns
      )
    ).split("\n");

    await expect(lines[args.bordered ? 1 : 0]).toBe(
      args.bordered ? `│ ${firstLine} │` : firstLine
    );
  },
};

export const Unicode: Story = {
  args: { message: "你好 👩‍💻 e\u0301" },
  play: async ({ args, canvas }) => {
    const terminal = canvas.getByRole("region", { name: "Box output" });
    await document.fonts.ready;
    const rowWidth =
      terminal.querySelector("pre")?.getBoundingClientRect().width ?? 0;
    await expect(rowWidth).toBeGreaterThan(0);
    for (const cell of terminal.querySelectorAll(".terminal-cell")) {
      const columns = Box.char(cell.textContent ?? "").cols;
      await expect(cell.getBoundingClientRect().width).toBeCloseTo(
        (rowWidth / args.columns) * columns,
        0
      );
    }
  },
};

export const Borderless: Story = {
  args: { bordered: false, columns: 20, message: "x" },
  play: async ({ args, canvas }) => {
    const terminal = canvas.getByRole("region", { name: "Box output" });
    const firstLine = terminal.textContent?.split("\n")[0] ?? "";
    await expect(Box.text(firstLine).cols).toBe(args.columns);
  },
};
