import { isNeverOpened, storedLink, webLink } from "../shared/link-rules";
import { quantity } from "../shared/text";
import type { OpenContext, OpenMode } from "../shared/types";

const REFUSED = "Konkord Commander does not open javascript: or data: links.";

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
 * window. Refuses javascript: and data: URLs whoever asks, as the last line
 * of defence; callers decide which other URLs are allowed (see openUrl,
 * openBookmarkUrl and openHistoryUrl).
 */
async function openChecked(url: string, mode: OpenMode, ctx: OpenContext): Promise<void> {
  if (isNeverOpened(url)) throw new Error(REFUSED);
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
 * and the rest open in new tabs after it. Refuses the lot when any of them
 * is a javascript: or data: URL (see openChecked).
 */
async function openAllChecked(urls: string[], mode: OpenMode, ctx: OpenContext): Promise<void> {
  if (urls.length === 0) return;
  if (urls.some(isNeverOpened)) throw new Error(REFUSED);
  if (urls.length === 1 || mode === "newWindow") {
    if (mode === "newWindow") await chrome.windows.create({ url: urls, focused: true });
    else await openChecked(urls[0], mode, ctx);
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

/**
 * Opens a link from the web side of the extension: GitHub results, custom
 * sources, favorites, recents and the About links. Only http and https
 * pages open, plus the extension's own fixed chrome:// links (see
 * webLink); anything else is refused with an error. This is the opener
 * for every new kind of result, unless its URLs are looked up in the
 * user's bookmarks or history.
 */
export async function openUrl(url: string, mode: OpenMode, ctx: OpenContext): Promise<void> {
  const link = webLink(url);
  if (!link) throw new Error("Konkord Commander opens only web pages (http and https) from here.");
  await openChecked(link, mode, ctx);
}

/**
 * Opens the URL of one bookmark. The caller must have looked the URL up
 * in Chrome's bookmarks by the bookmark's id, never taken it from a
 * message; then any scheme the bookmark holds opens, except javascript:
 * and data:.
 */
export async function openBookmarkUrl(url: string, mode: OpenMode, ctx: OpenContext): Promise<void> {
  const link = storedLink(url);
  if (!link) throw new Error(REFUSED);
  await openChecked(link, mode, ctx);
}

/**
 * Opens the URLs of several bookmarks at once, such as a folder's Open
 * all (see openAllChecked). The caller must have looked them up by
 * bookmark id; javascript: and data: bookmarks among them are skipped.
 */
export async function openBookmarkUrls(urls: string[], mode: OpenMode, ctx: OpenContext): Promise<void> {
  const links = urls.map(storedLink).filter((l): l is string => l !== null);
  await openAllChecked(links, mode, ctx);
}

/**
 * Tells whether Chrome's history has at least one visit to exactly this
 * URL.
 */
async function inHistory(url: string): Promise<boolean> {
  const visits = await chrome.history.getVisits({ url }).catch(() => []);
  return visits.length > 0;
}

/**
 * Opens one page from /history, but only when Chrome's history really
 * holds it, since the URL arrives in a message from the palette. Any
 * scheme the page has opens, except javascript: and data:. Throws with a
 * message for the user when the page is not in history.
 */
export async function openHistoryUrl(url: string, mode: OpenMode, ctx: OpenContext): Promise<void> {
  const link = storedLink(url);
  if (!link) throw new Error(REFUSED);
  if (!(await inHistory(link))) throw new Error("This page is not in your history any more, so it was not opened.");
  await openChecked(link, mode, ctx);
}

/**
 * Opens several pages from /history at once (see openAllChecked), each
 * only when Chrome's history really holds it. Pages that are not in
 * history, and javascript: and data: URLs, are left out. Returns how many
 * pages were left out, for the caller to tell the user.
 */
export async function openHistoryUrls(urls: string[], mode: OpenMode, ctx: OpenContext): Promise<number> {
  const links = urls.map(storedLink).filter((l): l is string => l !== null);
  const found = await Promise.all(links.map(inHistory));
  const open = links.filter((_, i) => found[i]);
  await openAllChecked(open, mode, ctx);
  return urls.length - open.length;
}

/**
 * Words the note for pages /history left unopened because they are not
 * in history any more, such as "2 pages are not in your history any
 * more, so they were not opened."
 */
export function notInHistoryNote(skipped: number): string {
  return skipped === 1
    ? "1 page is not in your history any more, so it was not opened."
    : `${quantity(skipped, "page")} are not in your history any more, so they were not opened.`;
}
