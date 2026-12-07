import type { Meta, StoryObj } from "@effect-boxes/storybook";
import { expect, within } from "storybook/test";
import metadata from "../../../app/content/guides/using-annotation.mdx?storybook-example=application-metadata&as=text";
import original from "../../../app/content/guides/using-annotation.mdx?storybook-example=attach-style&as=text";
import nested from "../../../app/content/guides/using-annotation.mdx?storybook-example=nest-styles&as=text";
import removed from "../../../app/content/guides/using-annotation.mdx?storybook-example=remove-styles&as=text";
import replaced from "../../../app/content/guides/using-annotation.mdx?storybook-example=replace-style&as=text";
import transformed from "../../../app/content/guides/using-annotation.mdx?storybook-example=transform-metadata&as=text";
import { AnsiPreview, PlainPreview } from "../../support/StaticPreviews";

const meta = {
  id: "guides-using-annotation",
  title: "Guides/Using Annotation/Annotations",
} satisfies Meta;

export default meta;

export const CompareStyles: StoryObj<typeof meta> = {
  render: () => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem" }}>
      {(
        [
          ["Attach a style", original],
          ["Replace an annotation", replaced],
          ["Nest styles", nested],
          ["Remove annotations", removed],
        ] as const
      ).map(([label, input]) => (
        <figure key={label} style={{ margin: 0 }}>
          <figcaption>{label}</figcaption>
          <AnsiPreview input={input} label={label} />
        </figure>
      ))}
    </div>
  ),
  play: async ({ canvas }) => {
    const replacement = within(
      canvas.getByRole("region", { name: "Replace an annotation" })
    );
    const rootStyle = getComputedStyle(replacement.getByText("Replaced"));
    const combinedStyle = getComputedStyle(replacement.getByText("Combined"));
    await expect(rootStyle.color).toBe(combinedStyle.color);
    await expect(Number(combinedStyle.fontWeight)).toBeGreaterThan(
      Number(rootStyle.fontWeight)
    );

    const removal = canvas.getByRole("region", { name: "Remove annotations" });
    const child = getComputedStyle(within(removal).getByText("Child"));
    const plain = getComputedStyle(within(removal).getByText("Parent Child"));
    await expect(child.color).not.toBe(plain.color);
    await expect(Number(child.fontWeight)).toBeGreaterThan(
      Number(plain.fontWeight)
    );
  },
};

export const ApplicationMetadata: StoryObj<typeof meta> = {
  render: () => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem" }}>
      {(
        [
          ["Inspect application data", metadata],
          ["Transform annotation data", transformed],
        ] as const
      ).map(([label, input]) => (
        <figure key={label} style={{ margin: 0 }}>
          <figcaption>{label}</figcaption>
          <PlainPreview input={input} label={label} />
        </figure>
      ))}
    </div>
  ),
};
