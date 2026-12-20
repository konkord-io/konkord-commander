import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from "vitest";
import type { Page } from "playwright";
import { launchExtension, openTabUrls, type Extension } from "./extension";
import { startHostileSite } from "./hostile-site";

let ext: Extension;
let site: Awaited<ReturnType<typeof startHostileSite>>;
let page: Page;

/**
 * Does what the shortcut does on the New Tab page: opens Commander's
 * takeover page in a new tab in the New Tab tab's place and closes that
 * one, as the background does (Chrome's command shortcuts can't be pressed
 * from a test). Returns the takeover page once the palette has focus.
 */
async function takeOver(p: Page): Promise<Page> {
  const opened = ext.context.waitForEvent("page");
  await ext.worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: "chrome://newtab/" });
    await chrome.tabs.create({ url: `chrome-extension://${chrome.runtime.id}/palette.html?mode=tab`, index: tab.index, windowId: tab.windowId });
    await chrome.tabs.remove(tab.id!);
  });
  const next = await opened;
  await next.waitForSelector("input.bp-input");
  await next.waitForTimeout(300);
  page = next;
  return next;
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
    page = await takeOver(page);
    expect(await page.title()).toBe("New Tab");
  });

  it("goes back to the New Tab page on Esc", async () => {
    page = await takeOver(page);
    await page.keyboard.press("Escape");
    await waitForNewTab(page);
  });

  it("does not come back with Back after Esc", async () => {
    page = await takeOver(page);
    await page.keyboard.press("Escape");
    await waitForNewTab(page);
    await page.goBack().catch(() => null);
    await page.waitForTimeout(800);
    expect(page.url()).not.toContain("palette.html");
  });

  it("opens a result in the same tab, and Back from there returns to the New Tab page", async () => {
    page = await takeOver(page);
    await page.keyboard.type("Takeover target", { delay: 10 });
    await page.waitForTimeout(400);
    await page.keyboard.press("Enter");
    await page.waitForURL(`${site.base}/visited`);
    expect(await openTabUrls(ext)).not.toContain("chrome://new-tab-page/");
    await page.goBack();
    await waitForNewTab(page);
  });
});
