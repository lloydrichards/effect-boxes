import { BoxPreview, type Meta, type StoryObj } from "@effect-boxes/storybook";
import downAndRight from "../../../app/content/guides/using-box.mdx?storybook-example=downAndRight&as=box";
import truncateCenter from "../../../app/content/guides/using-box.mdx?storybook-example=truncateCenter&as=box";
import truncateLeft from "../../../app/content/guides/using-box.mdx?storybook-example=truncateLeft&as=box";
import truncateRight from "../../../app/content/guides/using-box.mdx?storybook-example=truncateRight&as=box";
import upAndLeft from "../../../app/content/guides/using-box.mdx?storybook-example=upAndLeft&as=box";

const meta = { title: "Guides/Using Box/Bounds" } satisfies Meta;

export default meta;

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
