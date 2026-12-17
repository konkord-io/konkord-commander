import type { SettingsTab } from "../shared/settings-tabs";

/**
 * Opens the settings page, on a given tab if one is named. Without a tab it
 * leaves it to Chrome, which focuses the page if it is already open. With a
 * tab it reuses an open settings page, switching it to that tab and
 * bringing its window forward, or opens a new one.
 */
export async function openOptionsPage(tab?: SettingsTab): Promise<void> {
  if (!tab) {
    await chrome.runtime.openOptionsPage();
    return;
  }
  const base = chrome.runtime.getURL("options.html");
  const url = `${base}#${tab}`;
  const open = (await chrome.tabs.query({})).find((t) => t.url?.startsWith(base));
  if (open?.id == null) {
    await chrome.tabs.create({ url });
    return;
  }
  await chrome.tabs.update(open.id, { url, active: true });
  await chrome.windows.update(open.windowId, { focused: true });
}
