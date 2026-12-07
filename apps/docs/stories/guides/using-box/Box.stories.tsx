import { BoxPreview } from "@effect-boxes/storybook";
import preview from "../../../.storybook/preview";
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

const meta = preview.meta({
  id: "guides-using-box-composition",
  title: "Guides/Using Box/Box preview",
});

export const MultilineText = meta.story({
  render: () => <BoxPreview box={multilineText} label="Multiline text" />,
});

export const Constructors = meta.story({
  render: () => <BoxPreview box={constructors} label="Text and empty space" />,
});

export const WrapParagraph = meta.story({
  render: () => <BoxPreview box={paragraph} label="Wrapped paragraph" />,
});

export const EqualWidthColumns = meta.story({
  render: () => (
    <BoxPreview box={equalWidthColumns} label="Equal-width columns" />
  ),
});

export const HorizontalJoin = meta.story({
  render: () => <BoxPreview box={horizontalJoin} label="Horizontal join" />,
});

export const HorizontalPunctuation = meta.story({
  render: () => (
    <BoxPreview box={horizontalPunctuation} label="Horizontal punctuation" />
  ),
});

export const HorizontalSpacing = meta.story({
  render: () => (
    <BoxPreview box={horizontalSpacing} label="Horizontal spacing" />
  ),
});

export const VerticalJoin = meta.story({
  render: () => <BoxPreview box={verticalJoin} label="Vertical join" />,
});

export const VerticalPunctuation = meta.story({
  render: () => (
    <BoxPreview box={verticalPunctuation} label="Vertical punctuation" />
  ),
});

export const VerticalSpacing = meta.story({
  render: () => <BoxPreview box={verticalSpacing} label="Vertical spacing" />,
});

export const AppendTwoBoxes = meta.story({
  render: () => <BoxPreview box={append} label="Append two boxes" />,
});

export const CenterBias = meta.story({
  render: () => <BoxPreview box={centerBias} label="Two center alignments" />,
});

export const HorizontalAlignment = meta.story({
  render: () => (
    <BoxPreview box={horizontalAlignment} label="Horizontal alignment" />
  ),
});

export const VerticalAlignment = meta.story({
  render: () => (
    <BoxPreview box={verticalAlignment} label="Vertical alignment" />
  ),
});

export const AddSpaceAboveAndLeft = meta.story({
  render: () => (
    <BoxPreview box={downAndRight} label="Add space above and to the left" />
  ),
});

export const AddSpaceBelowAndRight = meta.story({
  render: () => (
    <BoxPreview box={upAndLeft} label="Add space below and to the right" />
  ),
});

export const KeepTextStart = meta.story({
  render: () => (
    <BoxPreview box={truncateLeft} label="Truncate text and keep the start" />
  ),
});

export const KeepTextEnd = meta.story({
  render: () => (
    <BoxPreview box={truncateRight} label="Truncate text and keep the end" />
  ),
});

export const KeepBothEnds = meta.story({
  render: () => (
    <BoxPreview box={truncateCenter} label="Truncate text and keep both ends" />
  ),
});
