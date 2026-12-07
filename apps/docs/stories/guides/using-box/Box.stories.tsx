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
import wrapParagraph from "../../../app/content/guides/using-box.mdx?storybook-example=paragraph&as=number-to-box";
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

export const MultilineText = meta.story(() => multilineText);

export const Constructors = meta.story(() => constructors);

export const WrapParagraph = meta.type<{ args: { width: number } }>().story({
  args: { width: 40 },
  argTypes: {
    width: {
      name: "Line width",
      control: { type: "range", min: 16, max: 80, step: 1 },
    },
  },
  render: ({ width }) => wrapParagraph(width),
});

export const EqualWidthColumns = meta.story(() => equalWidthColumns);

export const HorizontalJoin = meta.story(() => horizontalJoin);

export const HorizontalPunctuation = meta.story(() => horizontalPunctuation);

export const HorizontalSpacing = meta.story(() => horizontalSpacing);

export const VerticalJoin = meta.story(() => verticalJoin);

export const VerticalPunctuation = meta.story(() => verticalPunctuation);

export const VerticalSpacing = meta.story(() => verticalSpacing);

export const AppendTwoBoxes = meta.story(() => append);

export const CenterBias = meta.story(() => centerBias);

export const HorizontalAlignment = meta.story(() => horizontalAlignment);

export const VerticalAlignment = meta.story(() => verticalAlignment);

export const AddSpaceAboveAndLeft = meta.story(() => downAndRight);

export const AddSpaceBelowAndRight = meta.story(() => upAndLeft);

export const KeepTextStart = meta.story(() => truncateLeft);

export const KeepTextEnd = meta.story(() => truncateRight);

export const KeepBothEnds = meta.story(() => truncateCenter);
