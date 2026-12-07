import type { Meta, StoryObj } from "@effect-boxes/storybook";
import {
  playbackParameter,
  sendPlaybackCommand,
} from "@effect-boxes/storybook/playback";
import { expect, waitFor } from "storybook/test";
import { InteractiveSelect } from "./InteractiveSelect";

const meta = {
  title: "Terminal/Keyboard input",
  component: InteractiveSelect,
  parameters: {
    [playbackParameter]: "prompt",
    backgrounds: { disable: true },
  },
  render: (_, { id }) => <InteractiveSelect key={id} storyId={id} />,
} satisfies Meta<typeof InteractiveSelect>;

export default meta;

export const SelectFormat: StoryObj<typeof meta> = {
  play: async ({ canvas, id, userEvent, step }) => {
    const output = () =>
      canvas
        .getByRole("region", { name: "Format terminal" })
        .querySelector(".xterm-rows")?.textContent ?? "";
    const input = await canvas.findByRole("textbox", {
      name: "Terminal input",
    });
    await waitFor(() => expect(output()).toContain("Choose an output format"));
    await step(
      "Expose the keyboard instructions and leave Tab to the browser",
      async () => {
        await expect(input).toHaveAccessibleDescription(/choose a format/);
        for (const shiftKey of [false, true]) {
          const tab = new KeyboardEvent("keydown", {
            key: "Tab",
            keyCode: 9,
            shiftKey,
            bubbles: true,
            cancelable: true,
          });
          await expect(input.dispatchEvent(tab)).toBe(true);
        }
      }
    );
    await step("Move the selection and submit it", async () => {
      input.focus();
      await userEvent.keyboard("{ArrowDown}");
      await waitFor(() => expect(output()).toMatch(/>\s*ANSI/));
      await userEvent.keyboard("{Enter}");
      await waitFor(() => expect(output()).toContain("Selected ANSI"));
    });
    await step("Restart at the first choice", async () => {
      sendPlaybackCommand(id, "restart");
      await waitFor(() => expect(output()).toMatch(/>\s*Plain/));
    });
  },
};
