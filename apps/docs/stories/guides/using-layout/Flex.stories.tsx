import { BoxPreview, type Meta, type StoryObj } from "@effect-boxes/storybook";
import navbar from "../../../app/content/guides/using-layout.mdx?storybook-example=navbar&as=box";
import proportionalSplit from "../../../app/content/guides/using-layout.mdx?storybook-example=proportionalSplit&as=box";
import verticalSpace from "../../../app/content/guides/using-layout.mdx?storybook-example=verticalSpace&as=box";
import widthAwareContent from "../../../app/content/guides/using-layout.mdx?storybook-example=widthAwareContent&as=box";

const meta = { title: "Guides/Using Layout/Flex" } satisfies Meta;

export default meta;

export const NavbarSpacer: StoryObj<typeof meta> = {
  render: () => <BoxPreview box={navbar} label="Navbar spacer" />,
};

export const ProportionalSplit: StoryObj<typeof meta> = {
  render: () => (
    <BoxPreview box={proportionalSplit} label="Proportional split" />
  ),
};

export const WidthAwareContent: StoryObj<typeof meta> = {
  render: () => (
    <BoxPreview
      box={widthAwareContent}
      label="Content sized to allocated width"
    />
  ),
};

export const VerticalSpace: StoryObj<typeof meta> = {
  render: () => (
    <BoxPreview box={verticalSpace} label="Vertical space allocation" />
  ),
};
