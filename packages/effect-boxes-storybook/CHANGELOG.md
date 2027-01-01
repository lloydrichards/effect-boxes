# @effect-boxes/storybook

## 0.2.1

### Patch Changes

- [#231](https://github.com/lloydrichards/effect-boxes/pull/231) [`7c4a35a`](https://github.com/lloydrichards/effect-boxes/commit/7c4a35a883c1cf0d6394ba93658f943152ccaa8e) Thanks [@lloydrichards](https://github.com/lloydrichards)! - Refresh compatible dependencies while preserving existing Effect, React, and Storybook peer support.
- Updated dependencies [[`7c4a35a`](https://github.com/lloydrichards/effect-boxes/commit/7c4a35a883c1cf0d6394ba93658f943152ccaa8e)]:
  - effect-boxes@0.18.3

## 0.2.0

### Minor Changes

- [`ddd08e3`](https://github.com/lloydrichards/effect-boxes/commit/ddd08e315d51db8d4d2bb18ce1e297371764a214) Thanks [@lloydrichards](https://github.com/lloydrichards)! - Animation stories play automatically and show their playback state in the toolbar. Play tests start with a paused clock. Advance a paused animation with `await terminal.advanceBy(500)` or choose **Time** in the playback controls and enter milliseconds. Effect sleeps, schedules, and clock reads use the same virtual time.

- [`d21a5f5`](https://github.com/lloydrichards/effect-boxes/commit/d21a5f5f815b1786ed11abe826dcf0eb70985058) Thanks [@lloydrichards](https://github.com/lloydrichards)! - Return a Box or an Effect program from a story’s `render` function. The framework displays boxes and runs programs in a browser terminal. Pass a program factory as `render` to start a fresh session with the current Controls values. Use `terminalFor` in a play test to send keys, step a pending sleep, and check the screen.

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

- [`3c934b7`](https://github.com/lloydrichards/effect-boxes/commit/3c934b7062d07e296948806c7276a9625b3c67c7) Thanks [@lloydrichards](https://github.com/lloydrichards)! - Resize a running terminal from the Storybook toolbar or a play test with `await terminal.resize({ columns: 80, rows: 24 })`. Choose Fit canvas to follow the preview viewport.

## 0.1.1

### Patch Changes

- [#183](https://github.com/lloydrichards/effect-boxes/pull/183) [`d901569`](https://github.com/lloydrichards/effect-boxes/commit/d9015693659537f943e97653e35045d525a9573e) Thanks [@lloydrichards](https://github.com/lloydrichards)! - Disable Step after a finite animation finishes while keeping Play and Reset available.

## 0.1.0

### Minor Changes

- [#182](https://github.com/lloydrichards/effect-boxes/pull/182) [`55af35f`](https://github.com/lloydrichards/effect-boxes/commit/55af35f58e65c5781a6936b4ea17ce56cf10a092) Thanks [@lloydrichards](https://github.com/lloydrichards)! - Add a Storybook framework for previewing terminal layouts, testing keyboard input, and stepping through animation frames.

  ```ts
  export default {
    framework: "@effect-boxes/storybook",
    stories: ["../src/**/*.stories.@(ts|tsx)"],
  };
  ```
