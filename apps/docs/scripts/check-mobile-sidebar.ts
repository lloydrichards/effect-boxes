import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";

const server = await preview({
  configFile: false,
  build: { outDir: "build/client" },
  preview: { host: "127.0.0.1", port: 0 },
});
try {
  const url = server.resolvedUrls?.local[0];
  assert.ok(url, "Docs preview did not start");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      colorScheme: "light",
    });
    page.setDefaultTimeout(10_000);
    const errors: Error[] = [];
    page.on("pageerror", (error) => errors.push(error));

    // Hold back the app bundle until the reader has opened the menu.
    let releaseScripts = (): void => undefined;
    const scripts = new Promise<void>((resolve) => {
      releaseScripts = resolve;
    });
    await page.route("**/*", async (route) => {
      if (!route.request().url().startsWith(url)) return route.abort();
      if (route.request().resourceType() === "script") await scripts;
      await route.continue();
    });

    const trigger = page.getByRole("button", { name: "Toggle Sidebar" });
    const menu = page.getByRole("navigation", { name: "Documentation" });
    const group = (name: string) =>
      menu.locator("summary").filter({ hasText: name });
    const ui = group("Effect UI API reference");
    const storybook = group("Storybook API reference");
    const core = group("Core API reference");
    const openGroups = menu.locator("details[open]");
    try {
      await page.goto(new URL("tutorials/ticket-counter/", url).href, {
        waitUntil: "commit",
      });
      await trigger.tap();
      await menu.waitFor();
      assert.equal(await openGroups.count(), 0);
      // Native disclosures must work before any scripts load.
      await storybook.tap();
      await menu.getByRole("link", { name: "Terminal tests" }).waitFor();
    } finally {
      releaseScripts();
    }

    // Hydration must keep the menu open without a second tap.
    await page.getByRole("dialog", { name: "Sidebar" }).waitFor();
    await menu.getByRole("link", { name: "Terminal tests" }).waitFor();
    await ui.tap();
    await menu.getByRole("link", { name: "BoxesHost" }).tap();
    await page.waitForURL("**/api/boxeshost");
    await menu.waitFor({ state: "hidden" });
    await trigger.tap();
    await menu.waitFor();
    await menu
      .locator('a[aria-current="page"][href="/api/boxeshost"]')
      .waitFor();
    // Navigating through Effect UI must preserve the other open group.
    await menu.getByRole("link", { name: "Terminal tests" }).waitFor();
    assert.equal(await openGroups.count(), 2);
    await storybook.tap();
    await ui.tap();
    await menu.getByRole("link", { name: "Build a ticket counter" }).tap();
    await page.waitForURL("**/tutorials/ticket-counter");
    const contents = page.getByRole("button", { name: "On this page" });
    const links = page.getByRole("navigation", { name: "On this page" });
    const checkDestination = async (id: string) => {
      await page.locator(`#${id}:focus`).waitFor();
      const top = await page
        .locator(`#${id}`)
        .evaluate((el) => el.getBoundingClientRect().top);
      const header = await page.locator("header").first().boundingBox();
      assert.ok(
        header && top >= header.height && top < 150,
        `${id} landed at ${top}px`
      );
    };

    await contents.tap();
    await links.getByRole("link", { name: "Run the app" }).tap();
    await checkDestination("run-the-app");
    const adapter = page.locator('pre[data-file="main.ts"]');
    const box = await adapter.boundingBox();
    assert.ok(box && box.y + box.height < 844, "Missing Node adapter");
    const copy = page.getByRole("button", { name: "Copy main.ts" });
    const control = await copy.boundingBox();
    assert.ok(
      control && control.y + control.height <= box.y,
      "Copy overlaps code"
    );
    await page
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"]);
    await copy.tap();
    await page.getByRole("button", { name: "Copied" }).waitFor();
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      await adapter.textContent()
    );

    await contents.tap();
    await links
      .getByRole("link", { name: "Lay out the counter" })
      .press("Enter");
    await checkDestination("lay-out-the-counter");

    await trigger.tap();
    await menu.waitFor();
    assert.equal(await openGroups.count(), 0);
    await ui.tap();
    await menu.getByRole("link", { name: "Boxes", exact: true }).tap();
    await page.waitForURL("**/api/boxes");
    await contents.tap();
    await page.getByRole("searchbox").fill("component");
    await links.getByRole("link", { name: "component", exact: true }).tap();
    await checkDestination("component");
    await page.setViewportSize({ width: 1440, height: 900 });
    await ui.click();
    await menu.getByRole("link", { name: "Build a ticket counter" }).click();
    await links.getByRole("link", { name: "Run the app" }).press("Enter");
    await checkDestination("run-the-app");
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", { value: undefined });
    });
    await copy.click();
    await page
      .getByText("Select and copy the text manually.", { exact: false })
      .waitFor();
    await links.getByRole("link", { name: "Extend the counter" }).click();
    await links
      .locator('[aria-current="location"][href="#extend-the-counter"]')
      .waitFor();
    // At the end of a short guide, two links may land at the same scroll offset.
    await menu.getByRole("link", { name: "Style a typed layout" }).click();
    for (const section of [
      "preserve-inference-when-you-extend-the-layout",
      "check-what-the-decorator-receives",
    ]) {
      const link = links.locator(`[href="#${section}"]`);
      await link.click();
      await page.locator(`#${section}:focus`).waitFor();
      await links
        .locator(`[aria-current="location"][href="#${section}"]`)
        .waitFor();
    }
    assert.equal(await openGroups.count(), 0);
    await core.press("Enter");
    await menu.getByRole("link", { name: "FrameEncoder" }).waitFor();
    await storybook.press("Space");
    assert.equal(await openGroups.count(), 2);
    await core.press("Enter");
    await menu.getByRole("link", { name: "Terminal tests" }).click();
    await page.waitForURL("**/api/storybook-test");
    // Vite serves the prerendered directory index at the trailing-slash URL.
    await page.goto(new URL("api/storybook-test/", url).href);
    await menu
      .locator('a[aria-current="page"][href="/api/storybook-test"]')
      .waitFor();
    assert.equal(await openGroups.count(), 1);
    await page.getByRole("heading", { name: /^terminalFor\b/ }).waitFor();
    await storybook.press("Enter");
    assert.equal(await openGroups.count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
