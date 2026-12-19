import type { OpenContext, OpenMode } from "../shared/types";

/**
 * Looks up the tab the palette was opened from, or null when it is gone.
 */
export async function getTab(tabId: number | undefined): Promise<chrome.tabs.Tab | null> {
  if (tabId == null) return null;
  try {
    return await chrome.tabs.get(tabId);
  } catch {
    return null;
  }
}

/**
 * Finds the active tab of the most recently focused normal browser window,
 * used when the palette has no originating tab to act on.
 */
export async function getActiveNormalTab(): Promise<chrome.tabs.Tab | null> {
  const win = await chrome.windows.getLastFocused({ windowTypes: ["normal"] }).catch(() => null);
  if (!win?.id) return null;
  const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
  return tab ?? null;
}

/**
 * Opens a URL the way the user asked: replace the originating tab, open a
 * new tab next to it, or open a new window. Focuses the window that ends up
 * showing the URL, which matters when the palette ran in its own popup
 * window.
 */
export async function openUrl(url: string, mode: OpenMode, ctx: OpenContext): Promise<void> {
  if (mode === "newWindow") {
    await chrome.windows.create({ url, focused: true });
    return;
  }
  const tab = (await getTab(ctx.tabId)) ?? (await getActiveNormalTab());
  if (mode === "current" && tab?.id != null) {
    await chrome.tabs.update(tab.id, { url, active: true });
  } else {
    await chrome.tabs.create({
      url,
      active: true,
      windowId: tab?.windowId,
      index: tab ? tab.index + 1 : undefined,
      openerTabId: tab?.id,
    });
  }
  if (tab?.windowId != null) {
    await chrome.windows.update(tab.windowId, { focused: true });
  }
}

/**
 * Opens several URLs at once, in the order given: all together in one new
 * window, or in new tabs right after the originating tab with the first
 * one shown. In the same tab, the first URL replaces the originating tab
 * and the rest open in new tabs after it.
 */
export async function openUrls(urls: string[], mode: OpenMode, ctx: OpenContext): Promise<void> {
  if (urls.length === 0) return;
  if (urls.length === 1 || mode === "newWindow") {
    if (mode === "newWindow") await chrome.windows.create({ url: urls, focused: true });
    else await openUrl(urls[0], mode, ctx);
    return;
  }
  const tab = (await getTab(ctx.tabId)) ?? (await getActiveNormalTab());
  const rest = mode === "current" && tab?.id != null ? urls.slice(1) : urls;
  if (rest !== urls && tab?.id != null) await chrome.tabs.update(tab.id, { url: urls[0], active: true });
  for (const [i, url] of rest.entries()) {
    await chrome.tabs.create({
      url,
      active: rest === urls && i === 0,
      windowId: tab?.windowId,
      index: tab ? tab.index + 1 + i : undefined,
      openerTabId: tab?.id,
    });
  }
  if (tab?.windowId != null) await chrome.windows.update(tab.windowId, { focused: true });
}
