import { BoxPreview, type Meta, type StoryObj } from "@effect-boxes/storybook";
import { expect, within } from "storybook/test";
import dashboard from "../../../app/content/guides/common-patterns.mdx?storybook-example=activity-dashboard&as=box";
import components from "../../../app/content/guides/common-patterns.mdx?storybook-example=component-styles&as=text";
import conditional from "../../../app/content/guides/common-patterns.mdx?storybook-example=conditional-styles&as=text";
import equality from "../../../app/content/guides/common-patterns.mdx?storybook-example=equality&as=text";
import keyValue from "../../../app/content/guides/common-patterns.mdx?storybook-example=key-value-panel&as=box";
import statuses from "../../../app/content/guides/common-patterns.mdx?storybook-example=status-indicators&as=box";
import table from "../../../app/content/guides/common-patterns.mdx?storybook-example=table&as=box";
import transformed from "../../../app/content/guides/common-patterns.mdx?storybook-example=transformations&as=box";
import { AnsiPreview, PlainPreview } from "../../support/StaticPreviews";

const meta = {
  title: "Start here/Common patterns/Terminal layouts",
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const ComposeTransformations: Story = {
  render: () => (
    <BoxPreview box={transformed} label="Composed transformations" />
  ),
};

export const CompareBoxes: Story = {
  render: () => <PlainPreview input={equality} label="Box equality" />,
};

export const StatusIndicators: Story = {
  render: () => <BoxPreview box={statuses} label="Status indicators" />,
};

export const DataTable: Story = {
  render: () => <BoxPreview box={table} label="People and statuses" />,
  play: async ({ canvas }) => {
    await canvas.getByRole("region", { name: "People and statuses" })
      .ownerDocument.fonts.ready;
    const preview = within(
      canvas.getByRole("region", { name: "People and statuses" })
    );
    const badges = ["Active", "Away", "Offline"].map((status) =>
      preview.getByText(status, { exact: true })
    );
    const [first, ...otherBadges] = badges.map(
      (badge) => badge.getBoundingClientRect().left
    );
    for (const left of otherBadges) {
      await expect(left).toBeCloseTo(first ?? 0, 0);
    }
  },
};

export const KeyValuePanel: Story = {
  render: () => <BoxPreview box={keyValue} label="Host status" />,
};

export const ReuseComponentStyles: Story = {
  render: () => <AnsiPreview input={components} label="Deployment badge" />,
};

export const ActivityDashboard: Story = {
  render: () => <BoxPreview box={dashboard} label="Activity dashboard" />,
};

export const StyleFromStatus: Story = {
  render: () => <AnsiPreview input={conditional} label="Status by service" />,
};
