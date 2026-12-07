# @effect-boxes/storybook

Use Storybook 11 to preview static boxes, exercise terminal input, and test
animation one frame at a time.

For a complete setup with a browser test and a stepped animation, follow
[Building with Storybook](https://effect-boxes.lloydrichards.dev/guides/using-storybook).

## Set up Storybook

Install the framework in a project that uses `effect` and `effect-boxes`.
Use Node.js 24 and TypeScript 6 for the setup below.

```sh
npm install -D @effect-boxes/storybook \
  "storybook@~11.0.2" "vite@^8.3.0" "react@^19" "react-dom@^19" "typescript@^6"
```

Add `.storybook/main.ts`.

```ts
import { defineMain } from "@effect-boxes/storybook/node";

export default defineMain({
  framework: "@effect-boxes/storybook",
  stories: ["../src/**/*.stories.{ts,tsx}"],
});
```

Add `.storybook/preview.ts` to load the terminal font and theme.

```ts
import { definePreview } from "@effect-boxes/storybook/preview";

export default definePreview({ addons: [] });
```

Create `src/status.stories.ts` in Storybook 11’s CSF 4 format.

```ts
import { BoxPreview } from "@effect-boxes/storybook";
import * as Box from "effect-boxes/Box";
import preview from "../.storybook/preview";

const meta = preview.meta({ title: "Terminal/Status", component: BoxPreview });

export const Ready = meta.story({
  args: { box: Box.text("Ready").pipe(Box.border("rounded")) },
});
```

Run `npx storybook dev -p 6006` and open the **Ready** story. Run
`npx storybook build` to build the static site.

## Connect a story to Playback

Set the story's `terminalPlayback` parameter to `"prompt"` for **Restart
prompt**, or to `"animation"` for **Play**, **Pause**, **Step**, and **Reset**.
Pass the story context's `id` from its `render` function to your component.

Subscribe with `usePlaybackCommands(storyId, handler)` from
`@effect-boxes/storybook/playback`. Your handler owns the prompt state or
animation clock. An animation reports its running state with
`reportPlaybackStatus(storyId, running)` when the state changes and in
response to `"get-status"`. When a finite animation reaches its last frame,
call `reportPlaybackStatus(storyId, false, false)` to disable **Step**.
Report the same state in response to `"get-status"` until the animation resets.

Use `sendPlaybackCommand(id, "step")` in a `play` function to drive the same
command the panel uses. Assert the displayed frame before advancing again.
Use Storybook's browser input events to exercise keyboard behavior in the
terminal.

## Render a box in a React app

Import `BoxPreview` and load `@effect-boxes/storybook/styles.css` once in the
app. For plain ANSI-to-HTML conversion, import `renderTerminalPreview` from
`@effect-boxes/storybook/ansi`.
