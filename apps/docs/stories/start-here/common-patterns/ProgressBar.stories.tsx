import { BoxPreview, type Meta, type StoryObj } from "@effect-boxes/storybook";
import * as Box from "effect-boxes/Box";
import { expect } from "storybook/test";
import progressBar from "../../../app/content/guides/common-patterns.mdx?storybook-example=progress-bar&as=progress-to-box";

interface ProgressArgs {
  readonly value: number;
  readonly width: number;
}

const meta = {
  title: "Start here/Common patterns/Progress bar",
  args: { value: 70, width: 50 },
  argTypes: {
    value: { control: { type: "range", min: 0, max: 100, step: 1 } },
    width: { control: { type: "range", min: 0, max: 60, step: 1 } },
  },
  render: ({ value, width }) => (
    <BoxPreview
      box={progressBar(value, 100, width).pipe(Box.border("rounded"))}
      label="Progress bar"
    />
  ),
} satisfies Meta<ProgressArgs>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Download: Story = {};

export const Compact: Story = {
  args: { value: 25, width: 12 },
  play: async ({ canvas }) => {
    const bar = canvas.getByRole("region", { name: "Progress bar" });
    await expect(bar).toHaveTextContent("███░░░░░░░░░ 25%");
  },
};
