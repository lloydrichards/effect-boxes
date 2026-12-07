# @effect-boxes/storybook

Use Storybook 11 to preview static boxes, exercise terminal input, and test
animation one frame at a time.

## Set up Storybook

Install the framework in a project that uses `effect` and `effect-boxes`.
Use Node.js 24 for the commands below.

```sh
npm install -D @effect-boxes/storybook storybook@~11.0.2 vite@^8.3.0 react react-dom
```

Add `.storybook/main.ts`.

```ts
export default {
  framework: "@effect-boxes/storybook",
  stories: ["../src/**/*.stories.@(ts|tsx)"],
};
```

Create `src/status.stories.tsx`.

```tsx
import { BoxPreview, type Meta, type StoryObj } from "@effect-boxes/storybook";
import * as Box from "effect-boxes/Box";

const meta = {
  component: BoxPreview,
  args: { box: Box.text("Ready").pipe(Box.border("rounded")) },
} satisfies Meta<typeof BoxPreview>;

export default meta;
export const Ready: StoryObj<typeof meta> = {};
```

Run `npx storybook dev -p 6006` and open the **Ready** story. The framework
loads the terminal theme and font. Run `npx storybook build` to build the
static site.

If your project uses CSF 4, import `definePreview` from
`@effect-boxes/storybook/preview` in `.storybook/preview.ts` to load the same
theme and font.

```ts
import { definePreview } from "@effect-boxes/storybook/preview";

export default definePreview({ addons: [] });
```

## Connect a story to Playback

Set the story's `terminalPlayback` parameter to `"prompt"` for **Restart
prompt**, or to `"animation"` for **Play**, **Pause**, **Step**, and **Reset**.
Pass the story context's `id` from its `render` function to your component.

Subscribe with `usePlaybackCommands(storyId, handler)` from
`@effect-boxes/storybook/playback`. Your handler owns the prompt state or
animation clock. An animation reports its running state with
`reportPlaybackStatus(storyId, running)` when the state changes and in
response to `"get-status"`.

Use `sendPlaybackCommand(id, "step")` in a `play` function to drive the same
command the panel uses. Assert the displayed frame before advancing again.
Use Storybook's browser input events to exercise keyboard behavior in the
terminal.

The repository has complete [keyboard input](https://github.com/lloydrichards/effect-boxes/tree/main/apps/docs/stories/InteractiveSelect.stories.tsx)
and [tick animation](https://github.com/lloydrichards/effect-boxes/tree/main/apps/docs/stories/TickAnimation.stories.tsx) examples.
From the repository root, run `bun run --cwd apps/docs storybook` to try them.

## Render a box in a React app

Import `BoxPreview` and load `@effect-boxes/storybook/styles.css` once in the
app. For plain ANSI-to-HTML conversion, import `renderTerminalPreview` from
`@effect-boxes/storybook/ansi`.
