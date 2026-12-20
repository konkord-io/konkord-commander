import { PICKED_TABS_ACTION, pickedTabsActions } from "../../shared/container-actions";
import { quantity } from "../../shared/text";
import type { ActionDef, ResultItem } from "../../shared/types";
import { loadFavoriteBulkActions } from "../favorites";
import { tabIdOf } from "./tab-ids";
import { unknownAction } from "./rows";

interface PickedTab {
  item: ResultItem;
  tab: chrome.tabs.Tab & { id: number };
}

/**
 * Reads the tabs behind the rows picked in /tabs, in the order they were
 * picked, leaving out tabs that were closed meanwhile and incognito tabs.
 */
async function loadPicked(items: ResultItem[]): Promise<PickedTab[]> {
  const found = await Promise.all(items.map(async (item) => ({ item, tab: await chrome.tabs.get(tabIdOf(item)).catch(() => null) })));
  return found.filter((f): f is PickedTab => f.tab?.id != null && !f.tab.incognito);
}

/**
 * Reads the picked tabs like loadPicked, or throws when every one of them
 * is gone.
 */
async function requirePicked(items: ResultItem[]): Promise<PickedTab[]> {
  const picked = await loadPicked(items);
  if (picked.length === 0) throw new Error("These tabs are gone.");
  return picked;
}

/**
 * Gives a tab's address, or the one it is still loading.
 */
function urlOf(tab: chrome.tabs.Tab): string {
  return tab.url || tab.pendingUrl || "";
}

/**
 * Lists the ⌘K actions for the tabs picked in /tabs (see
 * pickedTabsActions), counting only tabs that are still open; Move to
 * this window counts those in other windows than currentWindow. The
 * favorites actions say just the number, as in "Add 3 to favorites".
 */
export async function pickedTabActions(items: ResultItem[], currentWindow: number | undefined): Promise<ActionDef[]> {
  const picked = await loadPicked(items);
  if (picked.length === 0) return [];
  const favorites = await loadFavoriteBulkActions(picked.map((p) => p.item), null);
  return pickedTabsActions(
    { urls: picked.map((p) => urlOf(p.tab)), elsewhere: picked.filter((p) => p.tab.windowId !== currentWindow).length },
    favorites,
  );
}

/**
 * Moves tabs into a new window, in the order given, and brings that
 * window to the front.
 */
async function moveToNewWindow(ids: number[]): Promise<void> {
  const [first, ...rest] = ids;
  const win = await chrome.windows.create({ tabId: first, focused: true });
  if (win?.id == null) throw new Error("Chrome could not open a new window.");
  if (rest.length) await chrome.tabs.move(rest, { windowId: win.id, index: -1 });
}

/**
 * Puts tabs into a new Chrome tab group, named title unless it is empty.
 * The group goes in the window the tabs share, or in this window when
 * they come from several, since a group lives in one window. Returns the
 * confirmation to show.
 */
async function groupTabs(picked: PickedTab[], title: string, currentWindow: number | undefined): Promise<string> {
  const windows = new Set(picked.map((p) => p.tab.windowId));
  const windowId = windows.size === 1 ? picked[0].tab.windowId : currentWindow;
  const ids = picked.map((p) => p.tab.id) as [number, ...number[]];
  const groupId = await chrome.tabs.group({ tabIds: ids, ...(windowId != null ? { createProperties: { windowId } } : {}) });
  if (title) await chrome.tabGroups.update(groupId, { title });
  const tabs = quantity(ids.length, "tab");
  return title ? `Grouped ${tabs} as “${title}”` : `Grouped ${tabs}`;
}

/**
 * Runs a ⌘K action on the tabs picked in /tabs: move those in other
 * windows into this one (currentWindow), move them all into a new
 * window, group them under the name typed (value), or close them.
 * Tabs closed meanwhile are skipped. Returns the confirmation to show.
 */
export async function runPickedTabAction(items: ResultItem[], actionId: string, value: string | undefined, currentWindow: number | undefined): Promise<string | void> {
  const picked = await requirePicked(items);
  const ids = picked.map((p) => p.tab.id);
  if (actionId === PICKED_TABS_ACTION.moveHere) {
    if (currentWindow == null) throw new Error("No browser window to move the tabs to.");
    const away = picked.filter((p) => p.tab.windowId !== currentWindow).map((p) => p.tab.id);
    if (away.length) await chrome.tabs.move(away, { windowId: currentWindow, index: -1 });
    return `Moved ${quantity(away.length, "tab")} to this window`;
  }
  if (actionId === PICKED_TABS_ACTION.newWindow) return moveToNewWindow(ids);
  if (actionId === PICKED_TABS_ACTION.group) return groupTabs(picked, (value ?? "").trim(), currentWindow);
  if (actionId === PICKED_TABS_ACTION.close) {
    await chrome.tabs.remove(ids);
    return `Closed ${quantity(ids.length, "tab")}`;
  }
  throw unknownAction(actionId);
}
