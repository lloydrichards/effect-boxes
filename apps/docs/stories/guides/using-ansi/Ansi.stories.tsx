import { BoxPreview, type Meta, type StoryObj } from "@effect-boxes/storybook";
import backgrounds from "../../../app/content/guides/using-ansi.mdx?storybook-example=background-colors&as=box";
import combined from "../../../app/content/guides/using-ansi.mdx?storybook-example=combined-styles&as=box";
import hex from "../../../app/content/guides/using-ansi.mdx?storybook-example=hex-colors&as=box";
import indexed from "../../../app/content/guides/using-ansi.mdx?storybook-example=indexed-colors&as=box";
import parent from "../../../app/content/guides/using-ansi.mdx?storybook-example=parent&as=box";
import rgbColors from "../../../app/content/guides/using-ansi.mdx?storybook-example=rgb-colors&as=box";
import standard from "../../../app/content/guides/using-ansi.mdx?storybook-example=standard-colors&as=box";
import styledAndPlain from "../../../app/content/guides/using-ansi.mdx?storybook-example=styled-and-plain&as=text";
import preview from "../../../app/content/guides/using-ansi.mdx?storybook-example=text-effects&as=box";
import { AnsiPreview } from "../../support/StaticPreviews";
import "./nested-ansi.css";
import { expect, within } from "storybook/test";

const meta = {
  id: "docs-ansi-styles",
  title: "Guides/Using ANSI/ANSI preview",
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const StandardForegrounds: Story = {
  render: () => (
    <BoxPreview box={standard} label={"Standard foreground colors"} />
  ),
  play: async ({ canvas }) => {
    const colors = ["Red", "Green", "Blue", "Yellow", "Magenta", "Cyan"].map(
      (name) => getComputedStyle(canvas.getByText(`${name} text`)).color
    );
    await expect(new Set(colors).size).toBe(6);
  },
};

export const BackgroundLabels: Story = {
  render: () => (
    <BoxPreview box={backgrounds} label={"ANSI background labels"} />
  ),
  play: async ({ canvas }) => {
    const colors = ["Warning", "Error", "Info"].map(
      (name) => getComputedStyle(canvas.getByText(name)).backgroundColor
    );
    await expect(new Set(colors).size).toBe(3);
    await expect(colors).not.toContain("rgba(0, 0, 0, 0)");
  },
};

export const IndexedColors: Story = {
  render: () => (
    <BoxPreview box={indexed} label={"Indexed foreground and background"} />
  ),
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
  render: () => (
    <BoxPreview box={rgbColors} label={"RGB foreground and background"} />
  ),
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
  render: () => (
    <BoxPreview box={hex} label={"Hex foreground and background"} />
  ),
  play: async ({ canvas }) => {
    await expect(
      getComputedStyle(canvas.getByText("Hex foreground")).color
    ).toBe("rgb(255, 102, 0)");
    await expect(
      getComputedStyle(canvas.getByText("Hex background")).backgroundColor
    ).toBe("rgb(51, 51, 51)");
  },
};

export const TextEffects: StoryObj<typeof meta> = {
  render: () => <BoxPreview box={preview} label={"ANSI text effects"} />,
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

const modes = ["Light", "Dark"] as const;

export const CombinedStyles: StoryObj<typeof meta> = {
  render: () => <BoxPreview box={combined} label="Combined ANSI styles" />,
  play: async ({ canvas }) => {
    const pending = getComputedStyle(canvas.getByText("PENDING"));
    await expect(pending.textDecorationLine).toBe("underline");
    const [red, green, blue] = rgb(
      getComputedStyle(canvas.getByText("Last foreground wins: green")).color
    );
    await expect(green).toBeGreaterThan(Math.max(red, blue));
  },
};

function schemes() {
  return (
    <div className="ansi-schemes">
      {modes.map((mode) => (
        <figure key={mode} className={`ansi-${mode.toLowerCase()}`}>
          <figcaption>{mode}</figcaption>
          <BoxPreview box={parent} label={`${mode} terminal`} />
        </figure>
      ))}
    </div>
  );
}

function rgb(color: string): [number, number, number] {
  const match = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(color);
  if (!match) throw new Error(`Expected an opaque sRGB color, got ${color}`);
  const [, red, green, blue] = match;
  return [Number(red), Number(green), Number(blue)];
}

function linearChannel(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(color: string): number {
  const [red, green, blue] = rgb(color);
  return (
    0.2126 * linearChannel(red) +
    0.7152 * linearChannel(green) +
    0.0722 * linearChannel(blue)
  );
}

export const RestoreParentStyle: StoryObj<typeof meta> = {
  render: schemes,
  play: async ({ canvas, step }) => {
    for (const mode of modes) {
      await step(`Check the ${mode.toLowerCase()} terminal`, async () => {
        const terminal = canvas.getByRole("region", {
          name: `${mode} terminal`,
        });
        const text = within(terminal);
        const first = getComputedStyle(
          text.getByText("Green parent |", { exact: false })
        );
        const child = getComputedStyle(
          text.getByText("red child", { exact: true })
        );
        const last = getComputedStyle(
          text.getByText("green again", { exact: false })
        );
        await expect(last.color).toBe(first.color);
        await expect(child.fontWeight).toBe(first.fontWeight);
        await expect(last.fontWeight).toBe(first.fontWeight);
        const [parentRed, parentGreen, parentBlue] = rgb(first.color);
        const [childRed, childGreen, childBlue] = rgb(child.color);
        await expect(parentGreen).toBeGreaterThan(
          Math.max(parentRed, parentBlue)
        );
        await expect(childRed).toBeGreaterThan(Math.max(childGreen, childBlue));

        const terminalStyle = getComputedStyle(terminal);
        await expect(terminalStyle.colorScheme).toBe(mode.toLowerCase());
        const background = luminance(terminalStyle.backgroundColor);
        for (const style of [first, child, last]) {
          await expect(Number(style.fontWeight)).toBeGreaterThan(
            Number(terminalStyle.fontWeight)
          );
          const foreground = luminance(style.color);
          const contrast =
            (Math.max(background, foreground) + 0.05) /
            (Math.min(background, foreground) + 0.05);
          await expect(contrast).toBeGreaterThanOrEqual(4.5);
        }
      });
    }
  },
};

export const StyledAndPlain: StoryObj<typeof meta> = {
  render: () => (
    <AnsiPreview input={styledAndPlain} label="Styled and plain output" />
  ),
};
