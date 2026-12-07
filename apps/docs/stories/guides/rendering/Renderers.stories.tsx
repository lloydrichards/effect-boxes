import type { Meta, StoryObj } from "@effect-boxes/storybook";
import { expect, waitFor, within } from "storybook/test";
import ansiWhitespace from "../../../app/content/guides/rendering.mdx?storybook-example=ansi-whitespace&as=text";
import plainWhitespace from "../../../app/content/guides/rendering.mdx?storybook-example=plain-whitespace&as=text";
import outputs from "../../../app/content/guides/rendering.mdx?storybook-example=renderer-comparison&as=renderer-outputs";
import {
  AnsiPreview,
  HtmlPreview,
  PlainPreview,
} from "../../support/StaticPreviews";

const meta = {
  id: "guides-rendering",
  title: "Guides/Rendering/Renderer comparison",
} satisfies Meta;
export default meta;

export const CompareRenderers: StoryObj<typeof meta> = {
  render: () => (
    <div style={{ display: "grid", gap: "1rem" }}>
      <figure style={{ margin: 0 }}>
        <figcaption>Plain output</figcaption>
        <PlainPreview input={outputs.plain} label="Plain output" />
      </figure>
      <figure style={{ margin: 0 }}>
        <figcaption>ANSI output</figcaption>
        <AnsiPreview input={outputs.ansi} label="ANSI output" />
      </figure>
      <figure style={{ margin: 0 }}>
        <figcaption>HTML output</figcaption>
        <HtmlPreview input={outputs.html} label="HTML output" height={90} />
      </figure>
    </div>
  ),
  play: async ({ canvas }) => {
    const plain = within(canvas.getByRole("region", { name: "Plain output" }));
    const ansi = within(canvas.getByRole("region", { name: "ANSI output" }));
    const plainText = plain.getByText("Hello world!");
    const ansiText = ansi.getByText("Hello", { exact: true });
    await expect(Number(getComputedStyle(ansiText).fontWeight)).toBeGreaterThan(
      Number(getComputedStyle(plainText).fontWeight)
    );
    const html = canvas.getByTitle("HTML output");
    if (!(html instanceof HTMLIFrameElement)) {
      throw new Error("Expected an HTML preview iframe");
    }
    await waitFor(async () => {
      const body = html.contentDocument?.body;
      if (!body) throw new Error("HTML preview has not loaded");
      await expect(
        within(body).getByRole("heading", { level: 2 })
      ).toHaveTextContent("Hello world!");
    });
  },
};

export const TrailingWhitespace: StoryObj<typeof meta> = {
  render: () => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem" }}>
      {(
        [
          ["Plain output", plainWhitespace],
          ["ANSI output", ansiWhitespace],
        ] as const
      ).map(([label, input]) => (
        <figure key={label} style={{ margin: 0 }}>
          <figcaption>{label}</figcaption>
          <PlainPreview input={JSON.stringify(input)} label={label} />
        </figure>
      ))}
    </div>
  ),
};
