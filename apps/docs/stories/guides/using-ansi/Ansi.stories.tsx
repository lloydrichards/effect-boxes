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
import { contrastRatio, rgb } from "../../support/color-contrast";
import { AnsiPreview } from "../../support/StaticPreviews";
import "./nested-ansi.css";
import { expect, within } from "storybook/test";

const meta = {
  id: "docs-ansi-styles",
  title: "Guides/Using ANSI/ANSI preview",
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

async function expectReadableColors(
  terminal: HTMLElement,
  labels: readonly string[]
): Promise<void> {
  const previous = terminal.style.colorScheme;
  const text = within(terminal);
  try {
    for (const scheme of ["light", "dark"]) {
      terminal.style.colorScheme = scheme;
      const fallback = getComputedStyle(terminal).backgroundColor;
      for (const label of labels) {
        const { color, backgroundColor } = getComputedStyle(
          text.getByText(label)
        );
        const background =
          backgroundColor === "rgba(0, 0, 0, 0)" ? fallback : backgroundColor;
        await expect(
          contrastRatio(color, background),
          `${label} in ${scheme} mode`
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  } finally {
    terminal.style.colorScheme = previous;
  }
}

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
    await expectReadableColors(
      canvas.getByRole("region", { name: "ANSI background labels" }),
      ["Warning", "Error", "Info"]
    );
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
    await expectReadableColors(
      canvas.getByRole("region", { name: "Indexed foreground and background" }),
      ["Purple foreground: 129", "Teal background: 30"]
    );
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
    await expectReadableColors(
      canvas.getByRole("region", { name: "RGB foreground and background" }),
      ["Orange text", "Custom teal", "Purple background"]
    );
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
    await expectReadableColors(
      canvas.getByRole("region", { name: "Hex foreground and background" }),
      ["Hex foreground", "Hex background"]
    );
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
    await expectReadableColors(
      canvas.getByRole("region", { name: "Combined ANSI styles" }),
      ["CRITICAL", "SUCCESS", "PENDING", "Last foreground wins: green"]
    );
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
        const background = terminalStyle.backgroundColor;
        for (const style of [first, child, last]) {
          await expect(Number(style.fontWeight)).toBeGreaterThan(
            Number(terminalStyle.fontWeight)
          );
          await expect(
            contrastRatio(style.color, background)
          ).toBeGreaterThanOrEqual(4.5);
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
