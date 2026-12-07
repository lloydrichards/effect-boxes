import { BoxPreview } from "@effect-boxes/storybook";
import { expect, within } from "storybook/test";
import preview from "../../../.storybook/preview";
import connectors from "../../../app/content/tutorials/directory-tree.mdx?storybook-example=connectors&as=box";
import flat from "../../../app/content/tutorials/directory-tree.mdx?storybook-example=flat&as=box";
import recursive from "../../../app/content/tutorials/directory-tree.mdx?storybook-example=recursive&as=box";
import styled from "../../../app/content/tutorials/directory-tree.mdx?storybook-example=styled&as=box";

const meta = preview.meta({
  id: "tutorials-directory-tree",
  title: "Tutorials/Directory tree/Tree preview",
});

export const TopLevelNames = meta.story({
  render: () => <BoxPreview box={flat} label="Top-level names" />,
});

export const AddConnectors = meta.story({
  render: () => <BoxPreview box={connectors} label="Tree with connectors" />,
});

export const NestedEntries = meta.story({
  render: () => <BoxPreview box={recursive} label="Recursive directory tree" />,
});

export const StyledNames = meta.story({
  render: () => <BoxPreview box={styled} label="Styled directory tree" />,
  play: async ({ canvas }) => {
    const tree = canvas.getByRole("region", { name: "Styled directory tree" });
    await expect(tree).toHaveTextContent(/│\s+└──\s+d\s+utils/);
    await expect(tree).toHaveTextContent(/└──\s+f\s+package\.json/);
    const content = within(tree);
    const directory = content.getByText("utils", { exact: true });
    const normal = Number(getComputedStyle(tree).fontWeight);
    await expect(
      Number(getComputedStyle(directory).fontWeight)
    ).toBeGreaterThan(normal);
    const file = content.getByText("package.json", { exact: true });
    await expect(Number(getComputedStyle(file).opacity)).toBeLessThan(1);
  },
});
