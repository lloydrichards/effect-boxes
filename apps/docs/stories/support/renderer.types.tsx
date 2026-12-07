// Compile these consumer contracts with the docs project's type-check.
import type { Meta, StoryObj } from "@effect-boxes/storybook";
import { Context, Effect, Terminal } from "effect";
import * as Box from "effect-boxes/Box";
import preview from "../../.storybook/preview";

const meta = preview.meta({
  component: ({ count }: { count: number }) => <span>{count}</span>,
  args: { count: 1 },
  decorators: [
    (Story) => (
      <section>
        <Story />
      </section>
    ),
  ],
});

const counter = meta.story({
  render: ({ count }) => Box.text(count.toFixed()),
  decorators: [
    (Story) => (
      <main>
        <Story />
      </main>
    ),
  ],
});
export const portableCounter = <counter.Component count={3} />;

meta.story(() =>
  Effect.flatMap(Terminal.Terminal, (terminal) => terminal.display("Ready"))
);
const extraService = Context.Service<{ readonly missing: true }>("Extra");
// @ts-expect-error Programs must provide services outside the browser terminal runtime.
meta.story({ render: () => Effect.asVoid(extraService) });
// @ts-expect-error The React component infers a numeric count.
meta.story({ args: { count: "one" } });
// @ts-expect-error Playback accepts prompt or animation.
meta.story({ parameters: { terminal: { playback: "paused" } } });

const objectMeta = {
  args: { count: 1 },
  render: ({ count }) => Box.text(count.toFixed()),
} satisfies Meta<{ count: number }>;
export const objectStory: StoryObj<typeof objectMeta> = {
  render: ({ count }) =>
    Effect.flatMap(Terminal.Terminal, (terminal) =>
      terminal.display(count.toFixed())
    ),
};

const greeting = preview.meta({
  render: Effect.fnUntraced(function* ({ prompt }: { prompt: string }) {
    const terminal = yield* Terminal.Terminal;
    yield* terminal.display(prompt);
  }),
});
greeting.story({ args: { prompt: "Who?" } });
// @ts-expect-error The program factory determines the type of the Control.
greeting.story({ args: { prompt: 42 } });
