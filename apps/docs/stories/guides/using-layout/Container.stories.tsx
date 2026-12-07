import { BoxPreview, type Meta, type StoryObj } from "@effect-boxes/storybook";
import nestedStatusPanel from "../../../app/content/guides/using-layout.mdx?storybook-example=nestedStatusPanel&as=box";
import paddedContent from "../../../app/content/guides/using-layout.mdx?storybook-example=paddedContent&as=box";

const meta = { title: "Guides/Using Layout/Container" } satisfies Meta;

export default meta;

export const PaddedContent: StoryObj<typeof meta> = {
  render: () => <BoxPreview box={paddedContent} label="Padded content" />,
};

export const NestedStatusPanel: StoryObj<typeof meta> = {
  render: () => (
    <BoxPreview box={nestedStatusPanel} label="Nested status panel" />
  ),
};
