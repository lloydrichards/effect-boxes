import { BoxPreview, type Meta, type StoryObj } from "@effect-boxes/storybook";
import { expect } from "storybook/test";
import backgrounds from "../../../app/content/guides/using-ansi.mdx?storybook-example=background-colors&as=box";
import hex from "../../../app/content/guides/using-ansi.mdx?storybook-example=hex-colors&as=box";
import indexed from "../../../app/content/guides/using-ansi.mdx?storybook-example=indexed-colors&as=box";
import rgb from "../../../app/content/guides/using-ansi.mdx?storybook-example=rgb-colors&as=box";
import standard from "../../../app/content/guides/using-ansi.mdx?storybook-example=standard-colors&as=box";

const meta = {
  title: "Guides/Using Ansi/Palette",
  component: BoxPreview,
} satisfies Meta<typeof BoxPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const StandardForegrounds: Story = {
  args: { box: standard, label: "Standard foreground colors" },
  play: async ({ canvas }) => {
    const colors = ["Red", "Green", "Blue", "Yellow", "Magenta", "Cyan"].map(
      (name) => getComputedStyle(canvas.getByText(`${name} text`)).color
    );
    await expect(new Set(colors).size).toBe(6);
  },
};

export const BackgroundLabels: Story = {
  args: { box: backgrounds, label: "ANSI background labels" },
  play: async ({ canvas }) => {
    const colors = ["Warning", "Error", "Info"].map(
      (name) => getComputedStyle(canvas.getByText(name)).backgroundColor
    );
    await expect(new Set(colors).size).toBe(3);
    await expect(colors).not.toContain("rgba(0, 0, 0, 0)");
  },
};

export const IndexedColors: Story = {
  args: { box: indexed, label: "Indexed foreground and background" },
  play: async ({ canvas }) => {
    await expect(
      getComputedStyle(canvas.getByText("Purple foreground: 129")).color
    ).toBe("rgb(175, 0, 255)");
    await expect(
      getComputedStyle(canvas.getByText("Teal background: 30")).backgroundColor
    ).toBe("rgb(0, 135, 135)");
  },
};

export const RgbColors: Story = {
  args: { box: rgb, label: "RGB foreground and background" },
  play: async ({ canvas }) => {
    await expect(getComputedStyle(canvas.getByText("Orange text")).color).toBe(
      "rgb(255, 165, 0)"
    );
    await expect(
      getComputedStyle(canvas.getByText("Purple background")).backgroundColor
    ).toBe("rgb(80, 40, 120)");
  },
};

export const HexColors: Story = {
  args: { box: hex, label: "Hex foreground and background" },
  play: async ({ canvas }) => {
    await expect(
      getComputedStyle(canvas.getByText("Hex foreground")).color
    ).toBe("rgb(255, 102, 0)");
    await expect(
      getComputedStyle(canvas.getByText("Hex background")).backgroundColor
    ).toBe("rgb(51, 51, 51)");
  },
};
