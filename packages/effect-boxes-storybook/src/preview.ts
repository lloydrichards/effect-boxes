import "@fontsource-variable/jetbrains-mono";
import "../styles.css";
import "../preview.css";
import { definePreview as defineReactPreview } from "@storybook/react-vite";
import type { InferTypes, PreviewAddonEntry } from "storybook/internal/csf";
import type { BoxesPreview, PreviewInput, StorybookTypes } from "./csf.js";
import { afterEach, beforeEach } from "./internal/playback-lifecycle.js";
import { applyDecorators } from "./renderer.js";

export type { TerminalOptions, TerminalProgram } from "./terminal.js";
export { afterEach, applyDecorators, beforeEach };

/**
 * Configures CSF stories that return a Box, a terminal program, or JSX.
 * @category constructors
 * @example
 * ```typescript
 * import { definePreview } from "@effect-boxes/storybook/preview";
 * export default definePreview({ addons: [] });
 * ```
 */
export function definePreview<Addons extends PreviewAddonEntry[]>(
  input: {
    addons: Addons;
  } & PreviewInput<StorybookTypes & InferTypes<Addons>>
): BoxesPreview<StorybookTypes & InferTypes<Addons>>;
export function definePreview(input: { addons: PreviewAddonEntry[] }): unknown {
  return defineReactPreview({
    ...input,
    addons: [{ applyDecorators, beforeEach, afterEach }, ...input.addons],
  });
}
