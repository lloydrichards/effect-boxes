import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";

// Story tests drive the terminal directly. This smoke test checks that the
// built manager can control the terminal across the preview iframe.
const server = await preview({
  configFile: false,
  build: { outDir: "storybook-static" },
  preview: { host: "127.0.0.1", port: 0 },
});
try {
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error("Storybook preview did not start");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10_000);
    const openStory = (id: string) =>
      page.goto(new URL(`?path=/story/${id}`, url).href);
    const openControls = () =>
      page
        .getByRole("button", { name: "Terminal controls", exact: true })
        .click();

    await openStory("guides-building-with-storybook-terminal--timed-greeting");

    const terminal = page.frameLocator("#storybook-preview-iframe");
    const input = terminal.getByRole("textbox", { name: "Terminal input" });
    const rows = terminal.locator(".xterm-rows > div");
    const playback = page
      .getByRole("toolbar")
      .getByRole("group", { name: "Animation playback" });
    const state = (value: string) =>
      playback.getByRole("status").filter({ hasText: value }).waitFor();
    const action = (name: string) =>
      playback.getByRole("button", { name, exact: true });

    await state("Playing");
    await page.setViewportSize({ width: 390, height: 720 });
    await action("Pause").click();
    await state("Paused");
    await input.pressSequentially("Ada");
    await input.press("Enter");
    await action("Step").click();
    await rows.filter({ hasText: "Hello, Ada!" }).waitFor();
    assert.equal(await rows.filter({ hasText: "Goodbye!" }).count(), 0);

    await page.setViewportSize({ width: 1280, height: 720 });
    await action("Play").click();
    await rows.filter({ hasText: "Goodbye!" }).waitFor();
    await state("Finished");
    await action("Run again").click();
    await state("Playing");
    await rows.filter({ hasText: "Name:" }).waitFor();
    assert.equal(await rows.filter({ hasText: "Goodbye!" }).count(), 0);

    await action("Pause").click();
    await state("Paused");
    await input.pressSequentially("Lin");
    await input.press("Enter");
    await action("Virtual time controls").click();
    await page.getByRole("spinbutton", { name: /Advance by/ }).fill("1000");
    await page.getByRole("button", { name: "Advance", exact: true }).click();
    await rows.filter({ hasText: "Hello, Lin!" }).waitFor();

    await openStory(
      "guides-building-with-storybook-responsive-terminal--job-status"
    );
    await openControls();
    await page
      .getByRole("combobox", { name: "Terminal size" })
      .selectOption("80×24");
    await rows.filter({ hasText: "80 × 24" }).waitFor();

    await openStory("docs-select-prompt--select-a-framework");
    const selection = rows.filter({ hasText: /⏵\s+React/ });
    await selection.waitFor();
    await input.press("Control+c");
    await rows.filter({ hasText: "Cancelled." }).waitFor();
    await openControls();
    await page.getByRole("button", { name: "Restart prompt" }).click();
    await selection.waitFor();
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
