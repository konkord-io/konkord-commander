import { chromium, type BrowserContext, type Page, type Worker } from "playwright";

export interface Extension {
  context: BrowserContext;
  worker: Worker;
  id: string;
}

/**
 * Starts Chromium with the built extension loaded, in a throwaway profile,
 * and waits for its service worker so tests can read the extension id.
 * With darkSystem the browser runs with a real dark system preference
 * instead of Playwright's emulated light one, so frames inherit it the way
 * they do on a computer set to dark.
 */
export async function launchExtension(extensionDir: string, { darkSystem = false } = {}): Promise<Extension> {
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    ...(darkSystem ? { colorScheme: null } : {}),
    args: [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`, ...(darkSystem ? ["--force-dark-mode"] : [])],
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  return { context, worker, id: new URL(worker.url()).host };
}

/**
 * Opens the palette over a page the same way the extension's shortcut does:
 * the background hands over an optional query, then injects content.js into
 * the page's tab. Waits until the palette has taken focus.
 */
export async function openPalette(ext: Extension, page: Page, query: string | null = null): Promise<void> {
  await page.bringToFront();
  const url = page.url();
  await ext.worker.evaluate(
    async ({ url, query }) => {
      const [tab] = await chrome.tabs.query({ url });
      await chrome.scripting.executeScript({
        target: { tabId: tab.id! },
        func: (q: string | null) => {
          (globalThis as Record<string, unknown>).__konkordQuery = q;
        },
        args: [query],
      });
      await chrome.scripting.executeScript({ target: { tabId: tab.id! }, files: ["content.js"] });
    },
    { url, query },
  );
  await page.waitForTimeout(800);
}

/**
 * Returns the URLs of every open tab, so a test can check that nothing a
 * page did made the extension open something.
 */
export async function openTabUrls(ext: Extension): Promise<string[]> {
  return ext.worker.evaluate(async () => (await chrome.tabs.query({})).map((t) => t.url ?? t.pendingUrl ?? ""));
}
