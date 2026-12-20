import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from "vitest";
import type { Page } from "playwright";
import { launchExtension, openTabUrls, type Extension } from "./extension";
import { startHostileSite } from "./hostile-site";

let ext: Extension;
let site: Awaited<ReturnType<typeof startHostileSite>>;
let page: Page;

/**
 * Does what the shortcut does on the New Tab page: loads Commander's
 * takeover page into that tab, as the background does when the overlay is
 * not allowed there (Chrome's command shortcuts can't be pressed from a
 * test). Waits until the palette has taken focus.
 */
async function takeOver(p: Page): Promise<void> {
  await ext.worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: "chrome://newtab/" });
    await chrome.tabs.update(tab.id!, { url: `${chrome.runtime.getURL("palette.html")}?mode=tab` });
  });
  await p.waitForURL(/palette\.html\?mode=tab/);
  await p.waitForSelector("input.bp-input");
  await p.waitForTimeout(300);
}

/**
 * Waits until the page shows the New Tab page again.
 */
async function waitForNewTab(p: Page): Promise<void> {
  await p.waitForURL((url) => url.href.startsWith("chrome://newtab") || url.href.startsWith("chrome://new-tab-page"), { timeout: 5000 });
}

beforeAll(async () => {
  site = await startHostileSite();
  ext = await launchExtension(inject("extensionDir"));
  await ext.worker.evaluate(async (url) => {
    await chrome.bookmarks.create({ parentId: "1", title: "Takeover target", url });
  }, `${site.base}/visited`);
});

afterAll(async () => {
  await ext?.context.close();
  await site?.close();
});

beforeEach(async () => {
  const anchor = await ext.context.newPage();
  for (const p of ext.context.pages()) if (p !== anchor) await p.close();
  const opened = ext.context.waitForEvent("page");
  await ext.worker.evaluate(() => chrome.tabs.create({ url: "chrome://newtab/" }));
  page = await opened;
  await page.waitForLoadState();
});

describe("the New Tab takeover page", () => {
  it("looks like an unchanged New Tab", async () => {
    await takeOver(page);
    expect(await page.title()).toBe("New Tab");
  });

  it("goes back to the New Tab page on Esc", async () => {
    await takeOver(page);
    await page.keyboard.press("Escape");
    await waitForNewTab(page);
  });

  it("does not come back with Back after Esc", async () => {
    await takeOver(page);
    await page.keyboard.press("Escape");
    await waitForNewTab(page);
    await page.goBack().catch(() => null);
    await page.waitForTimeout(800);
    expect(page.url()).not.toContain("palette.html");
  });

  it("opens a result in the same tab, and Back from there returns to the New Tab page", async () => {
    await takeOver(page);
    await page.keyboard.type("Takeover target", { delay: 10 });
    await page.waitForTimeout(400);
    await page.keyboard.press("Enter");
    await page.waitForURL(`${site.base}/visited`);
    expect(await openTabUrls(ext)).not.toContain("chrome://new-tab-page/");
    await page.goBack();
    await waitForNewTab(page);
  });
});
