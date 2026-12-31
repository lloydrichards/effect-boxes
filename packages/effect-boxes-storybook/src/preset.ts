import { fileURLToPath } from "node:url";

export {
  /** Supplies the React and Vite framework defaults. Storybook loads the preset automatically. */
  core,
  /**
   * Applies the React framework’s Vite configuration to the preview build.
   * Storybook runs this hook automatically. A custom preset can call it
   * before adding its own changes.
   *
   * @category utilities
   * @example
   * ```typescript
   * import { viteFinal as configureReact } from "@effect-boxes/storybook/preset";
   *
   * export const viteFinal: typeof configureReact = async (config, options) => {
   *   const preview = await configureReact(config, options);
   *   return { ...preview, clearScreen: false };
   * };
   * ```
   */
  viteFinal,
} from "@storybook/react-vite/preset";

/** @internal */
export function managerEntries(entries: string[] = []): string[] {
  return [...entries, fileURLToPath(new URL("./manager.js", import.meta.url))];
}

/** @internal */
export function previewAnnotations(entries: string[] = []): string[] {
  return [...entries, fileURLToPath(new URL("./preview.js", import.meta.url))];
}
