---
"@effect-boxes/storybook": minor
---

Return a Box or an Effect program from a story’s `render` function. The framework displays boxes and runs programs in a browser terminal. Pass a program factory as `render` to start a fresh session with the current Controls values. Use `terminalFor` in a play test to send keys, step a pending sleep, and check the screen.

```ts
const meta = preview.meta({
  args: { startingPercent: 0 },
  render: program,
});

export const Download = meta.story({
  parameters: { terminal: { playback: "animation" } },
  play: async (context) => {
    const terminal = await terminalFor(context);
    await terminal.step();
    await terminal.expectText("Done!");
  },
});
```
