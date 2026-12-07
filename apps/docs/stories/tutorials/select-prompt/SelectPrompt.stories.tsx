import type { Meta, StoryObj } from "@effect-boxes/storybook";
import {
  playbackParameter,
  sendPlaybackCommand,
} from "@effect-boxes/storybook/playback";
import { expect, waitFor, within } from "storybook/test";
import program from "../../../app/content/tutorials/select-prompt.mdx?storybook-example=program&as=program";
import { TerminalExample } from "../../TerminalExample";

const meta = {
  id: "docs-select-prompt",
  title: "Tutorials/Select prompt/Terminal prompt",
  parameters: { [playbackParameter]: "prompt" },
  render: (_, { id }) => (
    <TerminalExample
      key={id}
      storyId={id}
      kind="prompt"
      label="Select a framework"
      instructions="Use the arrow keys to choose a framework, Enter to submit, or Ctrl+C to cancel."
      program={program}
    />
  ),
} satisfies Meta;

export default meta;

export const SelectAFramework: StoryObj<typeof meta> = {
  play: async ({ canvas, id, step, userEvent }) => {
    const region = canvas.getByRole("region", { name: "Select a framework" });
    const terminal = within(region);
    const output = () => region.querySelector(".xterm-rows")?.textContent ?? "";
    const expectSelection = (name: string) =>
      waitFor(async () => {
        await expect(
          terminal.queryByRole("alert")?.textContent
        ).toBeUndefined();
        await expect(output()).toMatch(new RegExp(`⏵\\s+${name}`));
      });

    await step(
      "Use the keyboard to wrap the selection and submit Vue",
      async () => {
        await expectSelection("React");
        const input = terminal.getByRole("textbox", { name: "Terminal input" });
        await userEvent.click(input);
        await expect(input).toHaveFocus();
        await userEvent.keyboard("{ArrowUp}");
        await expectSelection("Svelte");
        await userEvent.keyboard("{ArrowDown}");
        await expectSelection("React");
        await userEvent.keyboard("{ArrowDown}");
        await expectSelection("Vue");
        await userEvent.keyboard("{Enter}");
        await waitFor(async () => {
          await expect(output()).toContain("You chose: vue");
          await expect(output()).not.toMatch(/React|Svelte|⏵/);
        });
      }
    );

    await step("Restart and cancel with Ctrl+C", async () => {
      sendPlaybackCommand(id, "restart");
      await expectSelection("React");
      await userEvent.click(
        terminal.getByRole("textbox", { name: "Terminal input" })
      );
      await userEvent.keyboard("{Control>}c{/Control}");
      await waitFor(() => expect(output()).toContain("Cancelled."));
    });

    await step("Restart and leave the terminal with Tab", async () => {
      sendPlaybackCommand(id, "restart");
      await waitFor(() => expect(output()).not.toContain("Cancelled."));
      await expectSelection("React");
      const input = terminal.getByRole("textbox", { name: "Terminal input" });
      await userEvent.click(input);
      await expect(input).toHaveAccessibleDescription(/arrow keys/);
      await userEvent.tab();
      await expect(input).not.toHaveFocus();
    });
  },
};
