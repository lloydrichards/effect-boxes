# @effect-boxes/storybook

Use Storybook 11 to preview static boxes, exercise terminal input, and test
animation one frame at a time.

For a complete setup with a browser test and a stepped animation, follow
[Building with Storybook](https://effect-boxes.lloydrichards.dev/guides/using-storybook).

## Set up Storybook

Install the framework in a project that uses `effect` and `effect-boxes`.
Use Node.js 24 and TypeScript 6 for the setup below.

```sh install=storybook
npm install -D --save-exact @effect-boxes/storybook@0.2.0 \
  storybook@11.0.2 "vite@^8.3.0" \
  "react@^19" "react-dom@^19" \
  "@types/react@^19" "@types/react-dom@^19" "typescript@^6"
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
import * as Box from "effect-boxes/Box";
import preview from "../.storybook/preview";

const meta = preview.meta({ title: "Terminal/Status" });

export const Ready = meta.story({
  render: () => Box.text("Ready").pipe(Box.border("rounded")),
});
```

Run `npx storybook dev -p 6006` and open the **Ready** story. Run
`npx storybook build` to build the static site.

## Run an Effect program

Pass a function that takes the story args and returns your CLI program as `render`.
Storybook calls it with the current Controls values. Each new Effect starts a fresh terminal session. Use `terminalFor` in a play test
to send browser input and assert the visible terminal rows.

```ts
import { terminalFor } from "@effect-boxes/storybook/test";
import { Effect, Terminal } from "effect";
import preview from "../.storybook/preview";

const greet = Effect.fnUntraced(function* ({ prompt }: { prompt: string }) {
  const terminal = yield* Terminal.Terminal;
  yield* terminal.display(`${prompt} `);
  const name = yield* terminal.readLine;
  yield* terminal.display(`Hello, ${name}!`);
});

const meta = preview.meta({
  title: "Terminal/Greeting",
  args: { prompt: "Name:" },
  render: greet,
});
export const Greeting = meta.story({
  parameters: { terminal: { label: "Greeting" } },
  play: async (context) => {
    const terminal = await terminalFor(context);
    await terminal.press("Ada{Enter}");
    await terminal.expectText("Hello, Ada!");
  },
});
```

Set `parameters.terminal.playback` to `"animation"` for programs that call `Effect.sleep`. Call
`await terminal.step()` to release the next pending sleep and then assert
the new frame. `await terminal.restart()` starts a fresh session. Use `await terminal.advanceBy(500)` to move a paused animation forward by 500 ms.
Effect clock reads, sleeps, and schedules share a timeline starting at zero.
Animation previews play automatically. During a Storybook `play` test the clock starts paused for deterministic assertions. After the test, unfinished animations play at normal speed. Use the canvas toolbar to **Pause**, **Step** to the next scheduled wake-up, or **Reset** the program. Open **Time** to advance by a chosen number of milliseconds while paused. Choose **Run again** after the program finishes.

Open **Terminal** in the canvas toolbar to see the size in cells and switch between **Fit canvas** and a fixed grid. The grid follows Storybook’s viewport selector. Call `await terminal.resize({ columns: 32, rows: 8 })` in a play test and `await terminal.resize("canvas")` to follow the canvas again. The running Effect receives updates through `Terminal.size`.

## Connect a custom component to playback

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
command the toolbar uses. Assert the displayed frame before advancing again.
Use Storybook's browser input events to exercise keyboard behavior in the
terminal.

## Render a box in a React app

Import `BoxPreview` and load `@effect-boxes/storybook/styles.css` once in the
app. For plain ANSI-to-HTML conversion, import `renderTerminalPreview` from
`@effect-boxes/storybook/ansi`.
