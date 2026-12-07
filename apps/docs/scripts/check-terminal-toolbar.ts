import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";
import { preview } from "vite";
import { contrastRatio } from "../stories/support/color-contrast";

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
      return page.frameLocator("#storybook-preview-iframe");
    };

    const openTerminal = async () => {
      if (
        !(await page
          .getByRole("dialog", { name: "Terminal controls" })
          .isVisible())
      )
        await page
          .getByRole("button", { name: "Terminal controls", exact: true })
          .click();
    };

    const playback = page
      .getByRole("toolbar")
      .getByRole("group", { name: "Animation playback" });
    const state = (value: string) =>
      playback.getByRole("status").filter({ hasText: value }).waitFor();
    const action = (name: string) =>
      playback.getByRole("button", { name, exact: true });
    const controlsTab = page.getByRole("tab", { name: /Controls/ });
    const progress = await openStory("docs-cmd-progress--redraw-progress");
    const progressRow = (text: string) =>
      progress.locator(".xterm-rows > div").filter({ hasText: text });
    await progressRow("Done!").waitFor();
    await state("Finished");
    await controlsTab.click();
    await page.getByRole("slider").press("End");
    await progressRow("Progress: 99%").waitFor();
    await progressRow("Done!").waitFor();
    await state("Finished");

    const prompt = await openStory("docs-select-prompt--select-a-framework");
    assert.equal(await playback.count(), 0);
    const input = prompt.getByRole("textbox", { name: "Terminal input" });
    await controlsTab.click();
    await page
      .getByRole("combobox", { name: /initialFramework/i })
      .selectOption({ label: "Vue" });
    await prompt
      .locator(".xterm-rows > div")
      .filter({ hasText: /⏵\s+Vue/ })
      .waitFor();
    await input.press("Control+c");
    await prompt
      .locator(".xterm-rows > div")
      .filter({ hasText: "Cancelled." })
      .waitFor();
    await openTerminal();
    await page
      .getByRole("button", { name: "Restart prompt", exact: true })
      .click();
    await prompt
      .locator(".xterm-rows > div")
      .filter({ hasText: /⏵\s+Vue/ })
      .waitFor();

    const greeting = await openStory(
      "guides-building-with-storybook-terminal--timed-greeting"
    );
    const greetingInput = greeting.getByRole("textbox", {
      name: "Terminal input",
    });
    const greetingRows = greeting.locator(".xterm-rows > div");
    await state("Playing");
    await page.setViewportSize({ width: 390, height: 720 });
    await action("Pause").click();
    await state("Paused");
    await action("Play").click();
    await state("Playing");
    assert.ok(await action("Step").isDisabled());
    await page.setViewportSize({ width: 1280, height: 720 });
    await openTerminal();
    const terminalMenu = page.getByRole("dialog", {
      name: "Terminal controls",
    });
    await terminalMenu
      .getByRole("combobox", { name: "Terminal size" })
      .waitFor();
    assert.equal(
      await terminalMenu.getByRole("button", { name: "Pause" }).count(),
      0
    );
    await page.keyboard.press("Escape");
    await greetingInput.pressSequentially("Old");
    await greetingRows.filter({ hasText: "Name: Old" }).waitFor();
    await page.getByRole("tab", { name: /Controls/ }).click();
    await page.locator("#control-prompt").fill("Who?");
    await greetingRows.filter({ hasText: "Who?" }).waitFor();
    assert.equal(await greetingRows.filter({ hasText: "Old" }).count(), 0);
    await greetingInput.pressSequentially("Ada");
    const viewport = page.getByRole("button", { name: /^Viewport size/ });
    const chooseViewport = async (name: string) => {
      await viewport.click();
      await page.getByRole("option", { name, exact: true }).click();
    };
    await chooseViewport("Small mobile");
    await greetingRows.filter({ hasText: "Who? Ada" }).waitFor();
    await state("Playing");
    await greetingInput.press("Enter");
    await greetingRows.filter({ hasText: "Hello, Ada!" }).waitFor();
    await greetingRows.filter({ hasText: "Goodbye!" }).waitFor();
    await state("Finished");
    await action("Run again").click();
    await state("Playing");
    await action("Pause").click();
    await state("Paused");
    await action("Reset").click();
    await action("Virtual time controls").click();
    await page.getByText("Virtual time 0 ms", { exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await greetingInput.pressSequentially("Ada");
    await greetingInput.press("Enter");
    await action("Virtual time controls").click();
    const advance = page.getByRole("button", { name: "Advance", exact: true });
    await advance.click();
    await page.getByText("Virtual time 500 ms", { exact: true }).waitFor();
    assert.equal(
      await greetingRows.filter({ hasText: "Hello, Ada!" }).count(),
      0
    );
    await advance.click();
    await greetingRows.filter({ hasText: "[1000 ms] Hello, Ada!" }).waitFor();
    await page.getByRole("spinbutton", { name: /Advance by/ }).fill("1000");
    await advance.click();
    await greetingRows.filter({ hasText: "[2000 ms] Goodbye!" }).waitFor();
    await page.keyboard.press("Escape");
    await state("Finished");
    await action("Run again").click();
    await state("Playing");
    await action("Pause").click();
    await state("Paused");
    await greetingInput.pressSequentially("Lin");
    await greetingInput.press("Enter");
    await action("Step").click();
    await greetingRows.filter({ hasText: "Hello, Lin!" }).waitFor();
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    await action("Play").press("Enter");
    await state("Playing");
    await page.clock.runFor(200);
    await action("Pause").press("Enter");
    await state("Paused");
    await page.clock.runFor(1200);
    assert.equal(await greetingRows.filter({ hasText: "Goodbye!" }).count(), 0);
    await action("Play").press("Enter");
    await state("Playing");
    await page.clock.runFor(850);
    await greetingRows.filter({ hasText: "Goodbye!" }).waitFor();
    await state("Finished");
    await page.clock.resume();

    console.log(
      "Animation stories play automatically, pause for manual time control, and replay after completion."
    );

    const responsive = await openStory(
      "guides-building-with-storybook-responsive-terminal--job-status"
    );
    const lines = responsive.locator(".xterm-rows > div");
    await chooseViewport("Small mobile");
    await lines.filter({ hasText: /^Tests: running\s*$/ }).waitFor();
    await openTerminal();
    const size = page.getByRole("combobox", { name: "Terminal size" });
    await size.selectOption("80×24");
    await lines.filter({ hasText: "80 × 24" }).waitFor();
    await lines.filter({ hasText: /Build: passed\s+Tests: running/ }).waitFor();
    await page.keyboard.press("Escape");
    await chooseViewport("Reset viewport");
    await lines.filter({ hasText: "80 × 24" }).waitFor();
    await openTerminal();
    await size.selectOption("canvas");
    await lines
      .filter({ hasText: /\d+ × \d+/, hasNotText: "80 × 24" })
      .waitFor();
    await page.keyboard.press("Escape");
    await chooseViewport("Small mobile");
    await lines.filter({ hasText: /^Tests: running\s*$/ }).waitFor();

    await page.goto(
      new URL("?path=/story/guides-using-layout-dashboard--full-width", url)
        .href
    );
    for (const [name, id] of [
      ["Auto Fit Cards", "guides-using-layout-dashboard--auto-fit-cards"],
      ["Narrow Canvas", "guides-using-layout-dashboard--narrow-canvas"],
    ] as const) {
      const row = page.getByRole("row", {
        name: new RegExp(`^${name}(?:\\.|$)`),
      });
      await row.press("Enter");
      await waitForStoryPlay(page, id);
      assert.ok(
        await row.evaluate((element) =>
          element.contains(element.ownerDocument.activeElement)
        ),
        `${name} keeps focus in the sidebar when opened with Enter`
      );
      if (name === "Auto Fit Cards") {
        await controlsTab.click();
        const width = page.getByRole("combobox", {
          name: "width",
          exact: true,
        });
        const grid = page
          .frameLocator("#storybook-preview-iframe")
          .getByRole("region", { name });
        await width.selectOption({ label: "65" });
        await grid
          .locator("pre")
          .filter({ hasText: /Alpha[^\n]*Beta[^\n]*Gamma/ })
          .waitFor();
        await width.selectOption({ label: "30" });
        await grid
          .locator("pre")
          .filter({ hasText: "Zeta", hasNotText: /Alpha[^\n]*Beta/ })
          .waitFor();
      }
    }
    const dashboard = page
      .frameLocator("#storybook-preview-iframe")
      .getByRole("region", { name: "Dashboard" });
    await dashboard.press("ArrowRight");
    await page.waitForFunction(() => {
      const frame = document.querySelector<HTMLIFrameElement>(
        "#storybook-preview-iframe"
      );
      return (
        (frame?.contentDocument?.querySelector('[aria-label="Dashboard"]')
          ?.scrollLeft ?? 0) > 0
      );
    });
    console.log(
      "Layout stories preserve sidebar focus and the dashboard scrolls by keyboard."
    );

    const narrow = await browser.newPage({
      viewport: { width: 320, height: 720 },
    });
    try {
      await checkNarrowPreviews(narrow, url);
    } finally {
      await narrow.close();
    }
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}

async function waitForStoryPlay(page: Page, id: string): Promise<void> {
  // Storybook runs the story's play function on load. Wait for it before using the toolbar.
  await page.waitForFunction((storyId) => {
    const iframe = document.querySelector<HTMLIFrameElement>(
      "#storybook-preview-iframe"
    );
    const preview = iframe?.contentWindow ?? window;
    const channel = Reflect.get(preview, "__STORYBOOK_ADDONS_CHANNEL__");
    const result = channel?.last("storyFinished")?.[0];
    if (result?.storyId !== storyId) return false;
    if (result.status !== "success")
      throw new Error(`Story play failed: ${storyId}`);
    return true;
  }, id);
}

async function checkNarrowPreviews(page: Page, url: string): Promise<void> {
  const id = "docs-select-prompt--select-a-framework";
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto(new URL(`iframe.html?id=${id}&viewMode=story`, url).href);
    await waitForStoryPlay(page, id);
    const terminal = page.locator(".effect-boxes-emulator");
    const rows = terminal
      .locator(".xterm-rows > div")
      .filter({ hasText: /Vue|Svelte|enter select/ });
    const background = await terminal.evaluate(
      (element) => getComputedStyle(element).backgroundColor
    );
    const colors = await rows.evaluateAll((lines) =>
      lines.flatMap((line) =>
        Array.from(line.querySelectorAll("span"))
          .filter((span) => span.textContent?.trim())
          .map((span) => getComputedStyle(span).color)
      )
    );
    assert.equal(await rows.count(), 3);
    assert.ok(colors.length >= 3);
    for (const color of colors) {
      assert.ok(
        contrastRatio(color, background) >= 4.5,
        `Prompt text in ${colorScheme} mode: ${color}`
      );
    }
    assert.ok(
      await terminal.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
    );
  }

  const responsiveId =
    "guides-building-with-storybook-responsive-terminal--job-status";
  await page.setViewportSize({ width: 1024, height: 720 });
  await page.goto(
    new URL(`iframe.html?id=${responsiveId}&viewMode=story`, url).href
  );
  await waitForStoryPlay(page, responsiveId);
  const dimensions = page.locator(".xterm-rows > div").first();
  await dimensions.filter({ hasText: / × 24/ }).waitFor();
  const jobs = page.locator(".xterm-rows > div");
  await jobs.filter({ hasText: /Build: passed\s+Tests: running/ }).waitFor();
  await page.setViewportSize({ width: 320, height: 720 });
  await jobs.filter({ hasText: /^Tests: running\s*$/ }).waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  );
  const fullHeight = await dimensions.textContent();
  await page.setViewportSize({ width: 320, height: 210 });
  await page.waitForFunction(
    (original) =>
      document.querySelector(".xterm-rows > div")?.textContent !== original,
    fullHeight
  );
  const shortRows = Number((await dimensions.textContent())?.split(" × ")[1]);
  assert.ok(shortRows >= 1 && shortRows < 24);
  await page.setViewportSize({ width: 320, height: 720 });
  await dimensions.filter({ hasText: / × 24/ }).waitFor();

  await page.goto(
    new URL(
      "iframe.html?id=docs-ansi-styles--restore-parent-style&viewMode=story",
      url
    ).href
  );
  for (const label of ["Light terminal", "Dark terminal"]) {
    await assertContainedScroll(page.getByRole("region", { name: label }));
  }
  console.log(
    "Narrow program terminals fit, static previews scroll internally, and prompt text meets 4.5:1 contrast."
  );
}

async function assertContainedScroll(
  preview: ReturnType<Page["locator"]>
): Promise<void> {
  await preview.waitFor();
  const sizes = await preview.evaluate((element) => ({
    documentWidth: element.ownerDocument.documentElement.scrollWidth,
    viewportWidth: element.ownerDocument.documentElement.clientWidth,
    scrollWidth: element.scrollWidth,
    clientWidth: element.clientWidth,
  }));
  assert.equal(sizes.documentWidth, sizes.viewportWidth);
  assert.ok(sizes.scrollWidth > sizes.clientWidth);
}
