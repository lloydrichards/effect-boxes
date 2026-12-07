import { BoxPreview, type Meta, type StoryObj } from "@effect-boxes/storybook";
import append from "../../../app/content/guides/using-box.mdx?storybook-example=append&as=box";
import centerBias from "../../../app/content/guides/using-box.mdx?storybook-example=centerBias&as=box";
import horizontalAlignment from "../../../app/content/guides/using-box.mdx?storybook-example=horizontalAlignment&as=box";
import horizontalJoin from "../../../app/content/guides/using-box.mdx?storybook-example=horizontalJoin&as=box";
import horizontalPunctuation from "../../../app/content/guides/using-box.mdx?storybook-example=horizontalPunctuation&as=box";
import horizontalSpacing from "../../../app/content/guides/using-box.mdx?storybook-example=horizontalSpacing&as=box";
import verticalAlignment from "../../../app/content/guides/using-box.mdx?storybook-example=verticalAlignment&as=box";
import verticalJoin from "../../../app/content/guides/using-box.mdx?storybook-example=verticalJoin&as=box";
import verticalPunctuation from "../../../app/content/guides/using-box.mdx?storybook-example=verticalPunctuation&as=box";
import verticalSpacing from "../../../app/content/guides/using-box.mdx?storybook-example=verticalSpacing&as=box";

const meta = { title: "Guides/Using Box/Composition" } satisfies Meta;

export default meta;

export const HorizontalJoin: StoryObj<typeof meta> = {
  render: () => <BoxPreview box={horizontalJoin} label="Horizontal join" />,
};

export const HorizontalPunctuation: StoryObj<typeof meta> = {
  render: () => (
    <BoxPreview box={horizontalPunctuation} label="Horizontal punctuation" />
  ),
};

export const HorizontalSpacing: StoryObj<typeof meta> = {
  render: () => (
    <BoxPreview box={horizontalSpacing} label="Horizontal spacing" />
  ),
};

export const VerticalJoin: StoryObj<typeof meta> = {
  render: () => <BoxPreview box={verticalJoin} label="Vertical join" />,
};

export const VerticalPunctuation: StoryObj<typeof meta> = {
  render: () => (
    <BoxPreview box={verticalPunctuation} label="Vertical punctuation" />
  ),
};

export const VerticalSpacing: StoryObj<typeof meta> = {
  render: () => <BoxPreview box={verticalSpacing} label="Vertical spacing" />,
};

export const AppendTwoBoxes: StoryObj<typeof meta> = {
  render: () => <BoxPreview box={append} label="Append two boxes" />,
};

export const CenterBias: StoryObj<typeof meta> = {
  render: () => <BoxPreview box={centerBias} label="Two center alignments" />,
};

export const HorizontalAlignment: StoryObj<typeof meta> = {
  render: () => (
    <BoxPreview box={horizontalAlignment} label="Horizontal alignment" />
  ),
};

export const VerticalAlignment: StoryObj<typeof meta> = {
  render: () => (
    <BoxPreview box={verticalAlignment} label="Vertical alignment" />
  ),
};
