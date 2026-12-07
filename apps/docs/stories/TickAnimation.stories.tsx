import type { Meta, StoryObj } from "@effect-boxes/storybook";
import {
  playbackParameter,
  sendPlaybackCommand,
} from "@effect-boxes/storybook/playback";
import { expect, waitFor } from "storybook/test";
import { TickAnimation } from "./TickAnimation";

const meta = {
  title: "Terminal/Tick animation",
  component: TickAnimation,
  parameters: {
    [playbackParameter]: "animation",
    backgrounds: { disable: true },
  },
  render: (_, { id }) => <TickAnimation key={id} storyId={id} />,
} satisfies Meta<typeof TickAnimation>;

export default meta;

export const MovingBlock: StoryObj<typeof meta> = {
  play: async ({ canvas, id, step }) => {
    const frame = canvas.getByRole("region", { name: "Animation frame" });
    await step("Advance exactly one tick per Step command", async () => {
      await expect(frame).toHaveTextContent("Tick 0");
      sendPlaybackCommand(id, "step");
      await waitFor(() => expect(frame).toHaveTextContent("Tick 1"));
      await expect(frame).toHaveTextContent(/│·█/);
      sendPlaybackCommand(id, "step");
      await waitFor(() => expect(frame).toHaveTextContent("Tick 2"));
      await expect(frame).toHaveTextContent(/│··█/);
    });
    await step("Reset the animation", async () => {
      sendPlaybackCommand(id, "reset");
      await waitFor(() => expect(frame).toHaveTextContent("Tick 0"));
      await expect(frame).toHaveTextContent(/│█/);
    });
  },
};
