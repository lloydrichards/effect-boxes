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
    try {
      await page.goto(new URL("tutorials/ticket-counter/", url).href, {
        waitUntil: "commit",
      });
      await trigger.tap();
      await menu.waitFor();
    } finally {
      releaseScripts();
    }

    // Hydration must keep the menu open without a second tap.
    await page.getByRole("dialog", { name: "Sidebar" }).waitFor();
    await menu.getByRole("link", { name: "BoxesHost" }).tap();
    await page.waitForURL("**/api/boxeshost");
    await menu.waitFor({ state: "hidden" });
    await trigger.tap();
    await menu.waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
