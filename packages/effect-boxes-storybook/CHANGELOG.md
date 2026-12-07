# @effect-boxes/storybook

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
