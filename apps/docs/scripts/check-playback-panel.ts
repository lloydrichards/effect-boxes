import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";
import { preview } from "vite";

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
    const openStory = async (id: string) => {
      await page.goto(new URL(`?path=/story/${id}`, url).href);
      await waitForStoryPlay(page, id);
      await page.getByRole("tab", { name: "Playback", exact: true }).click();
      return page.frameLocator("#storybook-preview-iframe");
    };

    await page.clock.install();
    const progress = await openStory("docs-cmd-progress--redraw-progress");
    const progressRow = (text: string) =>
      progress.locator(".xterm-rows > div").filter({ hasText: text });
    await progressRow("Progress: 0%").waitFor();
    await page.getByRole("button", { name: "Step", exact: true }).click();
    await progressRow("Progress: 100%").waitFor();
    await progressRow("Done!").waitFor();
    await page.getByRole("button", { name: "Reset", exact: true }).click();
    await progressRow("Progress: 0%").waitFor();
    await progressRow("Please wait").waitFor();

    // Give Play and Pause a fixed amount of browser time before the guide's sleep ends.
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    const play = page.getByRole("button", { name: "Play", exact: true });
    const pause = page.getByRole("button", { name: "Pause", exact: true });
    const step = page.getByRole("button", { name: "Step", exact: true });
    await play.press("Enter");
    await pause.waitFor();
    await page.clock.runFor(100);
    assert.equal(
      await step.isEnabled(),
      false,
      "Step is disabled while playing"
    );
    await pause.press("Enter");
    await play.waitFor();
    await page.clock.runFor(600);
    await progressRow("Progress: 0%").waitFor();
    await play.press("Enter");
    await pause.waitFor();
    await page.clock.runFor(600);
    await progressRow("Progress: 100%").waitFor();
    await page.clock.resume();

    const prompt = await openStory("docs-select-prompt--select-a-framework");
    const input = prompt.getByRole("textbox", { name: "Terminal input" });
    await input.press("Control+c");
    await prompt
      .locator(".xterm-rows > div")
      .filter({ hasText: "Cancelled." })
      .waitFor();
    await page
      .getByRole("button", { name: "Restart prompt", exact: true })
      .click();
    await prompt
      .locator(".xterm-rows > div")
      .filter({ hasText: /⏵\s+React/ })
      .waitFor();
    console.log(
      "Playback panel advanced, paused, reset, and restarted the docs examples."
    );
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}

async function waitForStoryPlay(page: Page, id: string): Promise<void> {
  // Storybook runs the story's play function on load. Wait for it before using the panel.
  await page.waitForFunction((storyId) => {
    const iframe = document.querySelector<HTMLIFrameElement>(
      "#storybook-preview-iframe"
    );
    const preview = iframe?.contentWindow;
    if (!preview) return false;
    const channel = Reflect.get(preview, "__STORYBOOK_ADDONS_CHANNEL__");
    const result = channel?.last("storyFinished")?.[0];
    if (result?.storyId !== storyId) return false;
    if (result.status !== "success")
      throw new Error(`Story play failed: ${storyId}`);
    return true;
  }, id);
}
