import { BoxPreview, type Meta, type StoryObj } from "@effect-boxes/storybook";
import constructors from "../../../app/content/guides/using-box.mdx?storybook-example=constructors&as=box";
import equalWidthColumns from "../../../app/content/guides/using-box.mdx?storybook-example=equalWidthColumns&as=box";
import multilineText from "../../../app/content/guides/using-box.mdx?storybook-example=multilineText&as=box";
import paragraph from "../../../app/content/guides/using-box.mdx?storybook-example=paragraph&as=box";

const meta = { title: "Guides/Using Box/Text" } satisfies Meta;

export default meta;

export const MultilineText: StoryObj<typeof meta> = {
  render: () => <BoxPreview box={multilineText} label="Multiline text" />,
};

export const Constructors: StoryObj<typeof meta> = {
  render: () => <BoxPreview box={constructors} label="Text and empty space" />,
};

export const WrapParagraph: StoryObj<typeof meta> = {
  render: () => <BoxPreview box={paragraph} label="Wrapped paragraph" />,
};

export const EqualWidthColumns: StoryObj<typeof meta> = {
  render: () => (
    <BoxPreview box={equalWidthColumns} label="Equal-width columns" />
  ),
};
