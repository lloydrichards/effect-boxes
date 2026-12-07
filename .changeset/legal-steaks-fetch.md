---
"@effect-boxes/storybook": minor
---

Run Effect programs in a browser terminal with `terminalStory`. Use `terminalFor` in a play test to send keys, step a pending sleep, and check the screen.

```ts
export const Download = meta.story({
  ...terminalStory(program, { label: "Download", playback: "animation" }),
  play: async (context) => {
    const terminal = await terminalFor(context);
    await terminal.step();
    await terminal.expectText("Done!");
  },
});
```
