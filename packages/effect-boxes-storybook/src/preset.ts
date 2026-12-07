import { fileURLToPath } from "node:url";

export { core, viteFinal } from "@storybook/react-vite/preset";

/** @internal */
export function managerEntries(entries: string[] = []): string[] {
  return [...entries, fileURLToPath(new URL("./manager.js", import.meta.url))];
}

/** @internal */
export function previewAnnotations(entries: string[] = []): string[] {
  return [...entries, fileURLToPath(new URL("./preview.js", import.meta.url))];
}
