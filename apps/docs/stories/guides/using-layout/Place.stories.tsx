import { BoxPreview, type Meta, type StoryObj } from "@effect-boxes/storybook";
import centeredContent from "../../../app/content/guides/using-layout.mdx?storybook-example=centeredContent&as=box";
import clippedContent from "../../../app/content/guides/using-layout.mdx?storybook-example=clippedContent&as=box";

const meta = { title: "Guides/Using Layout/Place" } satisfies Meta;

export default meta;

export const CenteredContent: StoryObj<typeof meta> = {
  render: () => <BoxPreview box={centeredContent} label="Centered content" />,
};

export const ClippedContent: StoryObj<typeof meta> = {
  render: () => (
    <BoxPreview box={clippedContent} label="Content clipped on both axes" />
  ),
};
