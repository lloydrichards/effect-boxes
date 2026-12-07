---
"@effect-boxes/storybook": minor
---

Return a Box or an Effect program from a story’s `render` function. The framework displays boxes and runs programs in a browser terminal. Use `terminalFor` in a play test to send keys, step a pending sleep, and check the screen.

```ts
export const Download = meta.story({
  render: () => program,
  parameters: { terminal: { playback: "animation" } },
  play: async (context) => {
    const terminal = await terminalFor(context);
    await terminal.step();
    await terminal.expectText("Done!");
  },
});
```
