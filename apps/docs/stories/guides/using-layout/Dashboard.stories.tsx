import { BoxPreview, type Meta, type StoryObj } from "@effect-boxes/storybook";
import { expect } from "storybook/test";
import dashboard from "../../../app/content/guides/using-layout.mdx?storybook-example=dashboard&as=box";

const meta = { title: "Guides/Using Layout/Dashboard" } satisfies Meta;

export default meta;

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
