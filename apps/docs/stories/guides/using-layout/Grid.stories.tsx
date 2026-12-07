import { BoxPreview, type Meta, type StoryObj } from "@effect-boxes/storybook";
import { useState } from "react";
import { expect, waitFor } from "storybook/test";
import makeGrid from "../../../app/content/guides/using-layout.mdx?storybook-example=autoGrid&as=number-to-box";
import fixedGrid from "../../../app/content/guides/using-layout.mdx?storybook-example=fixedGrid&as=box";

const meta = { title: "Guides/Using Layout/Grid" } satisfies Meta;

export default meta;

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
