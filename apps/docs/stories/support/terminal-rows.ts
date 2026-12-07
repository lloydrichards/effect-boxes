import { expect, waitFor } from "storybook/test";

export function expectTerminalRows(
  terminal: HTMLElement,
  visible: readonly string[]
): Promise<void> {
  return waitFor(async () => {
    await expect(
      terminal.querySelector("[role=alert]")?.textContent
    ).toBeUndefined();
    await expect(
      Array.from(terminal.querySelectorAll(".xterm-rows > div"), (row) =>
        row.textContent?.trim()
      ).filter(Boolean)
    ).toEqual(visible);
  });
}
