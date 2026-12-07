import * as Box from "effect-boxes/Box";
import { expect, within } from "storybook/test";
import preview from "../../../.storybook/preview";
import dashboard from "../../../app/content/guides/common-patterns.mdx?storybook-example=activity-dashboard&as=box";
import components from "../../../app/content/guides/common-patterns.mdx?storybook-example=component-styles&as=text";
import conditional from "../../../app/content/guides/common-patterns.mdx?storybook-example=conditional-styles&as=text";
import equality from "../../../app/content/guides/common-patterns.mdx?storybook-example=equality&as=text";
import keyValue from "../../../app/content/guides/common-patterns.mdx?storybook-example=key-value-panel&as=box";
import progressBar from "../../../app/content/guides/common-patterns.mdx?storybook-example=progress-bar&as=progress-to-box";
import statuses from "../../../app/content/guides/common-patterns.mdx?storybook-example=status-indicators&as=box";
import table from "../../../app/content/guides/common-patterns.mdx?storybook-example=table&as=box";
import transformed from "../../../app/content/guides/common-patterns.mdx?storybook-example=transformations&as=box";
import { AnsiPreview, PlainPreview } from "../../support/StaticPreviews";

const meta = preview.meta({
  id: "start-here-common-patterns-terminal-layouts",
  title: "Start here/Common patterns/Terminal patterns",
});

export const ComposeTransformations = meta.story(() => transformed);

export const CompareBoxes = meta.story({
  render: () => <PlainPreview input={equality} label="Box equality" />,
});

export const StatusIndicators = meta.story(() => statuses);

export const DataTable = meta.story({
  render: () => table,
  play: async ({ canvas, name }) => {
    await canvas.getByRole("region", { name }).ownerDocument.fonts.ready;
    const preview = within(canvas.getByRole("region", { name }));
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
});

export const KeyValuePanel = meta.story(() => keyValue);

export const ReuseComponentStyles = meta.story({
  render: () => <AnsiPreview input={components} label="Deployment badge" />,
});

export const ActivityDashboard = meta.story(() => dashboard);

export const StyleFromStatus = meta.story({
  render: () => <AnsiPreview input={conditional} label="Status by service" />,
});

interface ProgressArgs {
  readonly value: number;
  readonly width: number;
}

export const DownloadProgress = meta.type<{ args: ProgressArgs }>().story({
  args: { value: 70, width: 50 },
  argTypes: {
    value: { control: { type: "range", min: 0, max: 100, step: 1 } },
    width: { control: { type: "range", min: 0, max: 60, step: 1 } },
  },
  render: ({ value, width }) =>
    progressBar(value, 100, width).pipe(Box.border("rounded")),
});

export const CompactProgress = DownloadProgress.extend({
  args: { value: 25, width: 12 },
  play: async ({ args, canvas, name }) => {
    const bar = canvas.getByRole("region", { name });
    const filled = Math.round((args.value / 100) * args.width);
    await expect(bar).toHaveTextContent(
      `${"█".repeat(filled)}${"░".repeat(args.width - filled)} ${args.value}%`.trim()
    );
  },
});
