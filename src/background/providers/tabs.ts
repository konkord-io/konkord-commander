import { quantity, timeAgo } from "../../shared/text";
import { loadSettings } from "../../shared/settings";
import { loadTabSwitches } from "../recent-tabs";
import { dropIncognito } from "../incognito";
import { BUILTIN_ID, type BuiltinType } from "../../shared/commands";
import { urlOfFavoriteKey, type Favorite } from "../../shared/favorites";
import { rankByFields, splitTerms, TITLE_WEIGHT, URL_WEIGHT } from "../../shared/fuzzy";
import { foldByKey } from "../../shared/history-stacks";
import { dangerQuestion } from "../../shared/container-actions";
import type { ActionDef, OpenContext, Provider, ResultItem, SearchResult } from "../../shared/types";
import { getActiveNormalTab, getTab } from "../open";
import { bookmarkPageAction, runBookmarkPageAction } from "./bookmarks";
import { copyUrlAction, markClose, stackHeader, unknownAction, urlRow } from "./rows";
import { groupIdOf, runTabGroupAction, tabGroupActions } from "./tab-groups";
import { pickedTabActions, runPickedTabAction } from "./tab-picks";
import { FAVORITE_PAGE_PREFIX, tabIdOf } from "./tab-ids";

const TABS_PROVIDER_ID = BUILTIN_ID.tabs;
const TABS_PREFIX: BuiltinType = "tabs";

interface TabWindow {
  id: number;
  name: string;
  label: string;
  current: boolean;
}

/**
 * Finds the browser window the person is working in: the window of the tab
 * the palette was opened from, or else the last focused normal window, so
 * the fallback popup window never counts as it.
 */
async function currentWindowId(ctx: OpenContext): Promise<number | undefined> {
  const tab = (await getTab(ctx.tabId)) ?? (await getActiveNormalTab());
  return tab?.windowId;
}

/**
 * Orders tabs by when they were last used, newest first; a tab without a
 * timestamp counts as oldest.
 */
function byLastUsed(a: chrome.tabs.Tab, b: chrome.tabs.Tab): number {
  return (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0);
}

/**
 * Names the windows for group headers: the current window first as
 * "This window", the others as "Window 2", "Window 3", … in order of their
 * most recently used tab. The palette counts the tabs under each header.
 */
export function labelWindows(tabs: chrome.tabs.Tab[], currentId: number | undefined): Map<number, TabWindow> {
  const latest = new Map<number, number>();
  for (const t of tabs) {
    latest.set(t.windowId, Math.max(latest.get(t.windowId) ?? 0, t.lastAccessed ?? 0));
  }
  const ids = [...latest.keys()].sort((a, b) => {
    if (a === currentId) return -1;
    if (b === currentId) return 1;
    return (latest.get(b) ?? 0) - (latest.get(a) ?? 0);
  });
  const out = new Map<number, TabWindow>();
  let n = 1;
  for (const id of ids) {
    const current = id === currentId;
    const name = current ? "This window" : `Window ${++n}`;
    out.set(id, { id, current, name, label: name });
  }
  return out;
}

/**
 * Describes a tab's state for the right side of its row: whether it is the
 * tab you are on, pinned, playing sound or muted.
 */
function tabFlags(tab: chrome.tabs.Tab, currentTabId: number | undefined): string {
  return [
    tab.id === currentTabId && "Current tab",
    tab.pinned && "Pinned",
    tab.mutedInfo?.muted ? "Muted" : tab.audible && "Playing",
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Converts a tab into a palette row, with match positions for title and URL.
 */
function toItem(tab: chrome.tabs.Tab, detail: string, group: string | undefined, positions?: number[][]): ResultItem {
  return urlRow(
    { id: String(tab.id), providerId: TABS_PROVIDER_ID, title: tab.title ?? "", url: tab.url || tab.pendingUrl || "", detail, group },
    positions,
  );
}

/**
 * Reads the title and colour of every tab group, keyed by group id. Returns
 * an empty map when Chrome cannot tell, so tabs are then listed ungrouped.
 */
async function loadTabGroups(): Promise<Map<number, chrome.tabGroups.TabGroup>> {
  try {
    return new Map((await chrome.tabGroups.query({})).map((g) => [g.id, g]));
  } catch {
    return new Map();
  }
}

/**
 * Gathers the rows of tabs that are in a Chrome tab group into one open
 * stack per group, placed where its first tab in the list was: a header
 * with the group's name (or "Unnamed group"), its colour and how many of
 * its tabs are listed, with the tabs below it. The header can be folded
 * like a history stack. Tabs outside groups stay as they are.
 */
function groupRows(rows: { tab: chrome.tabs.Tab; item: ResultItem }[], groups: Map<number, chrome.tabGroups.TabGroup>, searching: boolean): ResultItem[] {
  const keyOf = ({ tab }: { tab: chrome.tabs.Tab }): string | null =>
    tab.groupId !== undefined && tab.groupId >= 0 && groups.has(tab.groupId) ? String(tab.groupId) : null;
  return foldByKey(rows, keyOf).map((f) => {
    if (f.kind === "item") return f.item.item;
    const group = groups.get(Number(f.key));
    const [top] = f.items;
    const n = f.items.length;
    const name = group?.title || "Unnamed group";
    const count = searching ? quantity(n, "match", "matches") : quantity(n, "tab");
    return stackHeader(top.item, {
      id: `group:${f.key}`,
      title: name,
      subtitle: `Tab group · ${count}`,
      stack: { name, count: n, items: f.items.map((r) => r.item), startOpen: true, color: group?.color },
    });
  });
}

/**
 * Lists every open tab in normal windows, grouped by window (this window
 * first), in the order of the window's tab bar. Each window lists all its
 * tabs (listed), so a favorite tab shows both in the Favorites group and
 * in its window, and the window's tab count matches its rows. Typing ranks all tabs by
 * fuzzy match on title and URL in one list, naming the window on the
 * right, up to limit matches with more set when there are others, so the
 * palette loads them as you scroll. Tabs in a Chrome tab group are shown
 * together under an open, foldable header for the group.
 */
async function search(query: string, limit: number, ctx: OpenContext): Promise<SearchResult> {
  const [allTabs, currentId, groups] = await Promise.all([chrome.tabs.query({ windowType: "normal" }), currentWindowId(ctx), loadTabGroups()]);
  const tabs = dropIncognito(allTabs);
  const windows = labelWindows(tabs, currentId);
  const currentTab = tabs.find((t) => t.windowId === currentId && t.active)?.id;
  const terms = splitTerms(query);
  if (terms.length === 0) {
    const windowOrder = [...windows.keys()];
    const order = tabs
      .slice()
      .sort((a, b) => {
        const w = windowOrder.indexOf(a.windowId) - windowOrder.indexOf(b.windowId);
        return w !== 0 ? w : a.index - b.index;
      });
    const items = groupRows(
      order.map((t) => ({ tab: t, item: { ...toItem(t, tabFlags(t, currentTab), windows.get(t.windowId)?.label), listed: true } })),
      groups,
      false,
    );
    return { items };
  }
  const ranked = rankByFields(
    tabs,
    terms,
    (t) => [
      { text: t.title ?? "", weight: TITLE_WEIGHT },
      { text: t.url || t.pendingUrl || "", weight: URL_WEIGHT },
    ],
    { limit: limit + 1, tieBreak: byLastUsed },
  );
  const rows = ranked.slice(0, limit).map(({ item: tab, positions, close }) => {
    const where = windows.get(tab.windowId);
    const detail = [where && !where.current ? where.name : "", tabFlags(tab, currentTab)].filter(Boolean).join(" · ");
    return { tab, item: markClose(toItem(tab, detail, undefined, positions), close) };
  });
  const items = groupRows(rows, groups, true);
  return ranked.length > limit ? { items, more: true } : { items };
}

/**
 * Says where a tab of the Favorites group is and when it was last used:
 * its window, with withPlace also its tab group (if any) and its place in
 * the tab bar, then "Current tab" or how long ago it was used, and any
 * other flags (pinned, muted or playing). For example
 * "This window · 2 min ago", or with withPlace
 * "Window 2 · Group Launch · Tab 1 · 1 h ago".
 */
export function favoritePlace(
  tab: Pick<chrome.tabs.Tab, "id" | "index" | "lastAccessed" | "pinned" | "audible" | "mutedInfo">,
  where: { window?: string; group?: string; currentTabId?: number; withPlace?: boolean },
  now: number = Date.now(),
): string {
  const current = tab.id === where.currentTabId;
  const used = current ? "Current tab" : tab.lastAccessed ? timeAgo(tab.lastAccessed, now) : "";
  const place = where.withPlace ? [where.group && `Group ${where.group}`, `Tab ${tab.index + 1}`] : [];
  const flags = tabFlags(tab as chrome.tabs.Tab, undefined);
  return [where.window, ...place, used, flags].filter(Boolean).join(" · ");
}

/**
 * Groups open tabs by the page they show, keeping the order of the first
 * tab of each page, with each page's tabs ordered by when they were last
 * used, newest first.
 */
export function tabsByPage<T extends Pick<chrome.tabs.Tab, "url" | "pendingUrl" | "lastAccessed">>(tabs: T[]): T[][] {
  const pages = new Map<string, T[]>();
  for (const tab of tabs) {
    const url = tab.url || tab.pendingUrl || "";
    pages.set(url, [...(pages.get(url) ?? []), tab]);
  }
  return [...pages.values()].map((list) => list.sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0)));
}

/**
 * Lists the open tabs showing a favorite page, for the Favorites group,
 * one row per page: the tab you used last, saying its window and when it
 * was used. A page open in several tabs gets a stack whose ↵ switches to
 * that tab and whose rows, shown with →, are all its tabs, each saying
 * where it is (see favoritePlace).
 */
async function favorites(favs: Favorite[], limit: number, ctx: OpenContext): Promise<ResultItem[]> {
  const urls = new Set(favs.map((f) => urlOfFavoriteKey(f.key)).filter(Boolean));
  if (urls.size === 0) return [];
  const [allTabs, currentId, groups] = await Promise.all([chrome.tabs.query({ windowType: "normal" }), currentWindowId(ctx), loadTabGroups()]);
  const tabs = dropIncognito(allTabs);
  const windows = labelWindows(tabs, currentId);
  const currentTabId = tabs.find((t) => t.windowId === currentId && t.active)?.id;
  const row = (tab: chrome.tabs.Tab, withPlace: boolean): ResultItem => {
    const group = tab.groupId !== undefined && tab.groupId >= 0 ? groups.get(tab.groupId) : undefined;
    const where = { window: windows.get(tab.windowId)?.name, group: group && (group.title || "Unnamed group"), currentTabId, withPlace };
    return toItem(tab, favoritePlace(tab, where), undefined);
  };
  return tabsByPage(tabs.filter((t) => urls.has(t.url || t.pendingUrl || "")))
    .slice(0, limit)
    .map(([top, ...rest]) => {
      if (rest.length === 0) return row(top, false);
      const all = [top, ...rest];
      return {
        ...row(top, false),
        id: `${FAVORITE_PAGE_PREFIX}${top.id}`,
        stack: { name: top.title || top.url || "", count: all.length, items: all.map((t) => row(t, true)), opens: true, noun: "tab" },
      };
    });
}

/**
 * Lists the tabs you switched to, in any window, newest first, for the
 * Recents group and All recents: each names its window and how long ago,
 * such as "This window · 2 min ago". The tab you are on is left out, as
 * are tabs that have closed. Undefined when Recents in /tabs is off.
 */
async function recents(limit: number, ctx: OpenContext): Promise<ResultItem[] | undefined> {
  if (!(await loadSettings()).recentTabs) return undefined;
  const [switches, allTabs, currentId] = await Promise.all([loadTabSwitches(), chrome.tabs.query({ windowType: "normal" }), currentWindowId(ctx)]);
  const tabs = dropIncognito(allTabs);
  const windows = labelWindows(tabs, currentId);
  const currentTab = tabs.find((t) => t.windowId === currentId && t.active)?.id;
  const byId = new Map(tabs.map((t) => [t.id, t]));
  const rows: ResultItem[] = [];
  for (const { tabId, at } of switches) {
    const tab = byId.get(tabId);
    if (!tab || tab.id === currentTab) continue;
    const where = windows.get(tab.windowId)?.name;
    rows.push(toItem(tab, [where, timeAgo(at)].filter(Boolean).join(" · "), undefined));
    if (rows.length >= limit) break;
  }
  return rows;
}

/**
 * Switches to a tab and brings its window to the front.
 */
async function focusTab(tabId: number): Promise<void> {
  const tab = await chrome.tabs.update(tabId, { active: true });
  if (tab?.windowId != null) await chrome.windows.update(tab.windowId, { focused: true });
}

/**
 * The built-in /tabs command: searches open tabs across windows, switches
 * to the chosen one, and offers tab actions in the ⌘K menu.
 */
export const tabsProvider: Provider = {
  id: TABS_PROVIDER_ID,
  label: "Tabs",
  prefix: TABS_PREFIX,
  placeholder: "Search open tabs",
  emptyText: "No open tabs.",
  enterLabel: "Switch to tab",
  listNoun: "tab",
  resultsGroup: "Tabs",
  search,
  favorites,
  recents,

  /**
   * Switches to the chosen tab; the open-mode keys do not apply to tabs.
   */
  async open(item) {
    await focusTab(tabIdOf(item));
  },

  /**
   * Lists the tab actions for the ⌘K menu. Move to this window is offered
   * only for tabs in another window. A tab group's row gets the group's
   * actions (see tabGroupActions).
   */
  async actions(item, ctx): Promise<ActionDef[]> {
    const groupId = groupIdOf(item);
    if (groupId !== undefined) return tabGroupActions(groupId);
    const tab = await chrome.tabs.get(tabIdOf(item)).catch(() => null);
    if (!tab) return [];
    const current = await currentWindowId(ctx);
    const others = (await chrome.tabs.query({ windowId: tab.windowId, pinned: false })).filter((t) => t.id !== tab.id).length;
    const actions: ActionDef[] = [
      { id: "close", label: "Close tab", kind: "run", busyLabel: "Closing…", icon: "close" },
      {
        id: "closeOthers",
        label: "Close other tabs in this tab's window",
        kind: "run",
        busyLabel: "Closing…",
        danger: true,
        icon: "closeOthers",
        ask: dangerQuestion(`Close other tabs (${others})`, false),
      },
      copyUrlAction(tab.url ?? ""),
      ...(tab.url ? [await bookmarkPageAction("Bookmark tab", tab.title, tab.url)] : []),
    ];
    if (tab.windowId !== current) actions.push({ id: "move", label: "Move to this window", kind: "run", busyLabel: "Moving…", icon: "move" });
    return actions;
  },

  /**
   * Runs a tab action: close it, close the other unpinned tabs in its
   * window, save the bookmark form (adding the tab's page, or editing its
   * existing bookmark), or move it into the current window and switch to it.
   * On a tab group's row it runs the group action (see runTabGroupAction).
   * Returns the confirmation to show.
   */
  async runAction(item, actionId, value, _mode, ctx) {
    const groupId = groupIdOf(item);
    if (groupId !== undefined) return runTabGroupAction(groupId, actionId, value);
    const tabId = tabIdOf(item);
    const tab = await chrome.tabs.get(tabId);
    const bookmarked = tab.url ? await runBookmarkPageAction(actionId, value, tab.url) : null;
    if (bookmarked) return bookmarked;
    if (actionId === "close") {
      await chrome.tabs.remove(tabId);
      return `Closed “${tab.title || tab.url}”`;
    }
    if (actionId === "closeOthers") {
      const others = await chrome.tabs.query({ windowId: tab.windowId, pinned: false });
      const ids = others.map((t) => t.id).filter((id): id is number => id != null && id !== tabId);
      if (ids.length) await chrome.tabs.remove(ids);
      return `Closed ${quantity(ids.length, "other tab")}`;
    }
    if (actionId === "move") {
      const windowId = await currentWindowId(ctx);
      if (windowId == null) throw new Error("No browser window to move the tab to.");
      await chrome.tabs.move(tabId, { windowId, index: -1 });
      await focusTab(tabId);
      return "Moved to this window";
    }
    throw unknownAction(actionId);
  },

  /**
   * Lists the ⌘K actions for several picked tabs (see pickedTabActions).
   */
  async bulkActions(items, ctx): Promise<ActionDef[]> {
    return pickedTabActions(items, await currentWindowId(ctx));
  },

  /**
   * Runs a ⌘K action on several picked tabs (see runPickedTabAction).
   */
  async runBulkAction(items, actionId, value, ctx) {
    return runPickedTabAction(items, actionId, value, await currentWindowId(ctx));
  },
};
