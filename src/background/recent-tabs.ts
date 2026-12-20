import { loadSettings, watchSettings } from "../shared/settings";
import { readKey } from "../shared/storage";

export interface TabSwitch {
  tabId: number;
  at: number;
}

const KEY = "recentTabs";
export const RECENT_TABS_CAP = 50;

/**
 * Returns a new list with the tab moved to the front as switched to at
 * the given time, dropping its older entry and trimming to the cap.
 */
export function pushTabSwitch(list: TabSwitch[], tabId: number, now: number, cap: number = RECENT_TABS_CAP): TabSwitch[] {
  return [{ tabId, at: now }, ...list.filter((r) => r.tabId !== tabId)].slice(0, cap);
}

/**
 * Returns a new list without the given tab.
 */
export function dropTabSwitch(list: TabSwitch[], tabId: number): TabSwitch[] {
  return list.filter((r) => r.tabId !== tabId);
}

/**
 * Keeps only well-formed entries of whatever was stored, newest first.
 */
export function cleanTabSwitches(raw: unknown): TabSwitch[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r): r is TabSwitch => !!r && typeof r.tabId === "number" && typeof r.at === "number")
    .sort((a, b) => b.at - a.at)
    .slice(0, RECENT_TABS_CAP);
}

/**
 * Reads the tabs switched to, newest first. Kept in session storage, so
 * it ends when the browser closes.
 */
export async function loadTabSwitches(): Promise<TabSwitch[]> {
  return cleanTabSwitches(await readKey<unknown>("session", KEY));
}

let queue: Promise<void> = Promise.resolve();

/**
 * Changes the stored list one change at a time, so quick events (a switch
 * and a window focus together) do not overwrite each other.
 */
function update(change: (list: TabSwitch[]) => TabSwitch[]): Promise<void> {
  queue = queue.then(async () => {
    await chrome.storage.session.set({ [KEY]: change(await loadTabSwitches()) });
  }).catch(() => undefined);
  return queue;
}

/**
 * Forgets every tab switch noted.
 */
export function clearTabSwitches(): Promise<void> {
  queue = queue.then(() => chrome.storage.session.remove(KEY)).catch(() => undefined);
  return queue;
}

/**
 * Notes that a tab was switched to now, unless Recents in /tabs is off or
 * the tab is in a window that is not a normal one, such as the palette's
 * popup window, or in an incognito window.
 */
async function note(tabId: number, windowId: number): Promise<void> {
  if (!(await loadSettings()).recentTabs) return;
  const win = await chrome.windows.get(windowId).catch(() => null);
  if (win?.type !== "normal" || win.incognito) return;
  await update((list) => pushTabSwitch(list, tabId, Date.now()));
}

/**
 * Starts noting the tabs you switch to, in any window: by switching tabs
 * and by moving focus to another window (its active tab). A closed tab is
 * forgotten, and turning the setting off clears what was noted.
 */
export function watchRecentTabs(): void {
  chrome.tabs.onActivated.addListener(({ tabId, windowId }) => {
    void note(tabId, windowId);
  });
  chrome.windows.onFocusChanged.addListener(async (windowId) => {
    if (windowId === chrome.windows.WINDOW_ID_NONE) return;
    const [tab] = await chrome.tabs.query({ active: true, windowId });
    if (tab?.id != null) await note(tab.id, windowId);
  });
  chrome.tabs.onRemoved.addListener((tabId) => {
    void update((list) => dropTabSwitch(list, tabId));
  });
  watchSettings((s) => {
    if (!s.recentTabs) void clearTabSwitches();
  });
}
