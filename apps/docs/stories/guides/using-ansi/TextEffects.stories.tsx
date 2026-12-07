import { BoxPreview, type Meta, type StoryObj } from "@effect-boxes/storybook";
import { expect } from "storybook/test";
import preview from "../../../app/content/guides/using-ansi.mdx?storybook-example=text-effects&as=box";

const meta = {
  title: "Guides/Using Ansi/Text effects",
  component: BoxPreview,
} satisfies Meta<typeof BoxPreview>;

export default meta;

export const Effects: StoryObj<typeof meta> = {
  args: { box: preview, label: "ANSI text effects" },
  play: async ({ canvas }) => {
    const terminal = canvas.getByRole("region", { name: "ANSI text effects" });
    const bold = getComputedStyle(canvas.getByText("Bold text"));
    await expect(Number(bold.fontWeight)).toBeGreaterThan(
      Number(getComputedStyle(terminal).fontWeight)
    );
    await expect(
      Number(getComputedStyle(canvas.getByText("Dim text")).opacity)
    ).toBeLessThan(1);
    await expect(
      getComputedStyle(canvas.getByText("Italic text")).fontStyle
    ).toBe("italic");
    await expect(
      getComputedStyle(canvas.getByText("Underlined text")).textDecorationLine
    ).toBe("underline");
    await expect(
      getComputedStyle(canvas.getByText("Strike")).textDecorationLine
    ).toBe("line-through");
  },
};
