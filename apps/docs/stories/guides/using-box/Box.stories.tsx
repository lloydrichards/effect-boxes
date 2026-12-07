import { BoxPreview, type Meta, type StoryObj } from "@effect-boxes/storybook";
import append from "../../../app/content/guides/using-box.mdx?storybook-example=append&as=box";
import centerBias from "../../../app/content/guides/using-box.mdx?storybook-example=centerBias&as=box";
import constructors from "../../../app/content/guides/using-box.mdx?storybook-example=constructors&as=box";
import downAndRight from "../../../app/content/guides/using-box.mdx?storybook-example=downAndRight&as=box";
import equalWidthColumns from "../../../app/content/guides/using-box.mdx?storybook-example=equalWidthColumns&as=box";
import horizontalAlignment from "../../../app/content/guides/using-box.mdx?storybook-example=horizontalAlignment&as=box";
import horizontalJoin from "../../../app/content/guides/using-box.mdx?storybook-example=horizontalJoin&as=box";
import horizontalPunctuation from "../../../app/content/guides/using-box.mdx?storybook-example=horizontalPunctuation&as=box";
import horizontalSpacing from "../../../app/content/guides/using-box.mdx?storybook-example=horizontalSpacing&as=box";
import multilineText from "../../../app/content/guides/using-box.mdx?storybook-example=multilineText&as=box";
import paragraph from "../../../app/content/guides/using-box.mdx?storybook-example=paragraph&as=box";
import truncateCenter from "../../../app/content/guides/using-box.mdx?storybook-example=truncateCenter&as=box";
import truncateLeft from "../../../app/content/guides/using-box.mdx?storybook-example=truncateLeft&as=box";
import truncateRight from "../../../app/content/guides/using-box.mdx?storybook-example=truncateRight&as=box";
import upAndLeft from "../../../app/content/guides/using-box.mdx?storybook-example=upAndLeft&as=box";
import verticalAlignment from "../../../app/content/guides/using-box.mdx?storybook-example=verticalAlignment&as=box";
import verticalJoin from "../../../app/content/guides/using-box.mdx?storybook-example=verticalJoin&as=box";
import verticalPunctuation from "../../../app/content/guides/using-box.mdx?storybook-example=verticalPunctuation&as=box";
import verticalSpacing from "../../../app/content/guides/using-box.mdx?storybook-example=verticalSpacing&as=box";

const meta = {
  id: "guides-using-box-composition",
  title: "Guides/Using Box/Box preview",
} satisfies Meta;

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

export const AddSpaceAboveAndLeft: StoryObj<typeof meta> = {
  render: () => (
    <BoxPreview box={downAndRight} label="Add space above and to the left" />
  ),
};

export const AddSpaceBelowAndRight: StoryObj<typeof meta> = {
  render: () => (
    <BoxPreview box={upAndLeft} label="Add space below and to the right" />
  ),
};

export const KeepTextStart: StoryObj<typeof meta> = {
  render: () => (
    <BoxPreview box={truncateLeft} label="Truncate text and keep the start" />
  ),
};

export const KeepTextEnd: StoryObj<typeof meta> = {
  render: () => (
    <BoxPreview box={truncateRight} label="Truncate text and keep the end" />
  ),
};

export const KeepBothEnds: StoryObj<typeof meta> = {
  render: () => (
    <BoxPreview box={truncateCenter} label="Truncate text and keep both ends" />
  ),
};
