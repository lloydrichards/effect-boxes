import { BoxPreview } from "@effect-boxes/storybook";
import { expect } from "storybook/test";
import preview from "../../../.storybook/preview";
import makeGrid from "../../../app/content/guides/using-layout.mdx?storybook-example=autoGrid&as=number-to-box";
import centeredContent from "../../../app/content/guides/using-layout.mdx?storybook-example=centeredContent&as=box";
import clippedContent from "../../../app/content/guides/using-layout.mdx?storybook-example=clippedContent&as=box";
import dashboard from "../../../app/content/guides/using-layout.mdx?storybook-example=dashboard&as=box";
import fixedGrid from "../../../app/content/guides/using-layout.mdx?storybook-example=fixedGrid&as=box";
import navbar from "../../../app/content/guides/using-layout.mdx?storybook-example=navbar&as=box";
import nestedStatusPanel from "../../../app/content/guides/using-layout.mdx?storybook-example=nestedStatusPanel&as=box";
import paddedContent from "../../../app/content/guides/using-layout.mdx?storybook-example=paddedContent&as=box";
import proportionalSplit from "../../../app/content/guides/using-layout.mdx?storybook-example=proportionalSplit&as=box";
import verticalSpace from "../../../app/content/guides/using-layout.mdx?storybook-example=verticalSpace&as=box";
import widthAwareContent from "../../../app/content/guides/using-layout.mdx?storybook-example=widthAwareContent&as=box";

const meta = preview.meta({
  id: "guides-using-layout-dashboard",
  title: "Guides/Using Layout/Layout preview",
});

export const NavbarSpacer = meta.story(() => navbar);

export const ProportionalSplit = meta.story(() => proportionalSplit);

export const WidthAwareContent = meta.story(() => widthAwareContent);

export const VerticalSpace = meta.story(() => verticalSpace);

export const PaddedContent = meta.story(() => paddedContent);

export const NestedStatusPanel = meta.story(() => nestedStatusPanel);

export const FixedCards = meta.story(() => fixedGrid);

const cardRows = {
  30: ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta"],
  50: ["Alpha Beta", "Gamma Delta", "Epsilon Zeta"],
  65: ["Alpha Beta Gamma", "Delta Epsilon Zeta"],
};

export const AutoFitCards = meta
  .type<{ args: { width: keyof typeof cardRows } }>()
  .story({
    args: { width: 50 },
    argTypes: {
      width: {
        name: "Available width",
        options: [30, 50, 65],
        control: "select",
      },
    },
    render: ({ width }) => makeGrid(width),
    play: async ({ args, canvas, name }) => {
      const grid = canvas.getByRole("region", { name });
      const rows = grid.textContent
        ?.split("\n")
        .filter((row) => row.includes("■"));
      await expect(
        rows?.map((row) =>
          [...row.matchAll(/■ (\w+)/g)].map((match) => match[1]).join(" ")
        )
      ).toEqual(cardRows[args.width]);
    },
  });

export const CenteredContent = meta.story(() => centeredContent);

export const ClippedContent = meta.story(() => clippedContent);

export const FullWidth = meta.story(() => dashboard);

export const NarrowCanvas = meta.story({
  render: () => (
    <div style={{ maxInlineSize: "20rem" }}>
      <BoxPreview box={dashboard} label="Dashboard" />
    </div>
  ),
  play: async ({ canvas, step }) => {
    const preview = canvas.getByRole("region", { name: "Dashboard" });

    await step(
      "Keep the cards aligned within the narrow viewport",
      async () => {
        await preview.ownerDocument.fonts.ready;
        const rows = preview.textContent?.split("\n") ?? [];
        const header = rows.find((line) => line.includes("Dashboard"));
        const cards = rows.find((line) => line.includes("Users"));

        await expect(header).toContain("Settings");
        await expect(cards).toContain("Revenue");
        await expect(cards).toContain("Errors");
        await expect(preview.scrollWidth).toBeGreaterThan(preview.clientWidth);
      }
    );
  },
});
