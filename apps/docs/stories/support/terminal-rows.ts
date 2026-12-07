import { expect, waitFor } from "storybook/test";

export function expectTerminalRows(
  terminal: HTMLElement,
  visible: readonly string[]
): Promise<void> {
  return waitFor(async () => {
    await expect(
      terminal.querySelector("[role=alert]")?.textContent
    ).toBeUndefined();
    const rows = Array.from(
      terminal.querySelectorAll(".xterm-rows > div"),
      (row) => row.textContent?.trimEnd() ?? ""
    );
    while (rows.at(-1) === "") rows.pop();
    await expect(rows).toEqual(visible);
  });
}
