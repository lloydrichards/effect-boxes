import { BoxPreview, type Meta, type StoryObj } from "@effect-boxes/storybook";
import { expect, within } from "storybook/test";
import parent from "../app/content/guides/using-ansi.mdx?storybook-example=parent";
import "./nested-ansi.css";

const modes = ["Light", "Dark"] as const;

const meta = {
  title: "Docs/ANSI styles",
  render: () => (
    <div className="ansi-schemes">
      {modes.map((mode) => (
        <figure key={mode} className={`ansi-${mode.toLowerCase()}`}>
          <figcaption>{mode}</figcaption>
          <BoxPreview box={parent} label={`${mode} terminal`} />
        </figure>
      ))}
    </div>
  ),
} satisfies Meta;

export default meta;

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
