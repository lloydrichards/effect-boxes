export {
  /**
   * Configures Storybook in `.storybook/main.ts`. Set the framework to
   * `@effect-boxes/storybook` so Storybook loads the terminal preset.
   *
   * @category constructors
   * @example
   * ```typescript
   * import { defineMain } from "@effect-boxes/storybook/node";
   *
   * export default defineMain({
   *   framework: "@effect-boxes/storybook",
   *   stories: ["../src/*.stories.ts"],
   * });
   * ```
   */
  defineMain,
  /** Describes the main configuration accepted by `defineMain`. */
  type StorybookConfig,
} from "@storybook/react-vite/node";
