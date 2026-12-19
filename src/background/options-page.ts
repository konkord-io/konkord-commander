import type { SettingsTab } from "../shared/settings-tabs";

/**
 * Opens the settings page, on a given page if one is named, and on one
 * setting of it if a setting id from the settings index is given (the
 * page then shows that setting and marks it for a moment). Without a page
 * it leaves it to Chrome, which focuses the page if it is already open.
 * With a page it reuses an open settings page, switching it to that page
 * and bringing its window forward, or opens a new one.
 */
export async function openOptionsPage(tab?: SettingsTab, setting?: string): Promise<void> {
  if (!tab) {
    await chrome.runtime.openOptionsPage();
    return;
  }
  const base = chrome.runtime.getURL("options.html");
  const url = `${base}#${tab}${setting ? `/${setting}` : ""}`;
  const open = (await chrome.tabs.query({})).find((t) => t.url?.startsWith(base));
  if (open?.id == null) {
    await chrome.tabs.create({ url });
    return;
  }
  await chrome.tabs.update(open.id, { url, active: true });
  await chrome.windows.update(open.windowId, { focused: true });
}
