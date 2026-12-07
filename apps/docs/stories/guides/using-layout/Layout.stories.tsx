import { BoxPreview, type Meta, type StoryObj } from "@effect-boxes/storybook";
import { useState } from "react";
import { expect, waitFor } from "storybook/test";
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

const meta = {
  id: "guides-using-layout-dashboard",
  title: "Guides/Using Layout/Layout preview",
} satisfies Meta;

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

export const PaddedContent: StoryObj<typeof meta> = {
  render: () => <BoxPreview box={paddedContent} label="Padded content" />,
};

export const NestedStatusPanel: StoryObj<typeof meta> = {
  render: () => (
    <BoxPreview box={nestedStatusPanel} label="Nested status panel" />
  ),
};

export const FixedCards: StoryObj<typeof meta> = {
  render: () => <BoxPreview box={fixedGrid} label="Fixed card grid" />,
};

function AutoGridPreview() {
  const [width, setWidth] = useState(50);

  return (
    <div style={{ display: "grid", gap: "1rem", justifyItems: "start" }}>
      <label style={{ display: "grid", gap: "0.25rem" }}>
        Available width
        <select
          value={width}
          onChange={(event) => setWidth(Number(event.currentTarget.value))}
        >
          <option value={30}>30 columns</option>
          <option value={50}>50 columns</option>
          <option value={65}>65 columns</option>
        </select>
      </label>
      <BoxPreview box={makeGrid(width)} label="Auto-fit card grid" />
    </div>
  );
}

export const AutoFitCards: StoryObj<typeof meta> = {
  render: () => <AutoGridPreview />,
  play: async ({ canvas, step, userEvent }) => {
    const grid = canvas.getByRole("region", { name: "Auto-fit card grid" });
    const availableWidth = canvas.getByRole("combobox", {
      name: "Available width",
    });
    const rowWith = (name: string) =>
      grid.textContent?.split("\n").find((line) => line.includes(name));

    await step("Lay out two cards across 50 columns", async () => {
      await expect(rowWith("Alpha")).toContain("Beta");
      await expect(rowWith("Gamma")).toContain("Delta");
    });

    await step("Reflow to three cards across 65 columns", async () => {
      await userEvent.selectOptions(availableWidth, "65");
      await waitFor(async () => {
        await expect(rowWith("Alpha")).toContain("Gamma");
        await expect(rowWith("Delta")).toContain("Zeta");
      });
    });

    await step("Stack the cards at 30 columns", async () => {
      await userEvent.selectOptions(availableWidth, "30");
      await waitFor(async () => {
        await expect(rowWith("Alpha")).not.toContain("Beta");
        await expect(rowWith("Beta")).toBeDefined();
      });
    });

    await userEvent.selectOptions(availableWidth, "50");
  },
};

export const CenteredContent: StoryObj<typeof meta> = {
  render: () => <BoxPreview box={centeredContent} label="Centered content" />,
};

export const ClippedContent: StoryObj<typeof meta> = {
  render: () => (
    <BoxPreview box={clippedContent} label="Content clipped on both axes" />
  ),
};

export const FullWidth: StoryObj<typeof meta> = {
  render: () => <BoxPreview box={dashboard} label="Dashboard" />,
};

export const NarrowCanvas: StoryObj<typeof meta> = {
  render: () => (
    <div style={{ maxInlineSize: "20rem" }}>
      <BoxPreview box={dashboard} label="Dashboard" />
    </div>
  ),
  play: async ({ canvas, step, userEvent }) => {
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

    await step("Reach the scrollable output by keyboard", async () => {
      await userEvent.tab();
      await expect(preview).toHaveFocus();
    });
  },
};
