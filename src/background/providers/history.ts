import { BUILTIN_PREFIXES } from "../../shared/commands";
import { urlOfFavoriteKey, type Favorite } from "../../shared/favorites";
import { splitTerms } from "../../shared/fuzzy";
import { rankHistory } from "../../shared/history-rank";
import { compileExcludes, excludePatternFor, excludeTest, HISTORY_DAYS, HISTORY_POOL_SIZE, MAX_EXCLUDE_LENGTH, MAX_HISTORY_EXCLUDES } from "../../shared/history-filters";
import { compileStackRules, foldIntoStacks, MAX_HISTORY_STACKS, normalizeStackRules, STACK_FOLD_MIN, stackOf, type Folded, type HistoryStackMode } from "../../shared/history-stacks";
import { loadSettings, saveSettings } from "../../shared/settings";
import type { ActionDef, Provider, ResultItem, SearchResult } from "../../shared/types";
import { openUrl } from "../open";
import { bookmarkPageAction, runBookmarkPageAction } from "./bookmarks";
import { copyUrlAction, unknownAction, urlRow } from "./rows";

const HISTORY_PROVIDER_ID = "builtin:history";
const HISTORY_PREFIX = BUILTIN_PREFIXES[1];

const POOL_TTL_MS = 10 * 60_000;
const MAX_STACK_ROWS = 200;
const STACK_ID_PREFIX = "stack:";
const DAY_MS = 86_400_000;

let pool: { at: number; items: Promise<chrome.history.HistoryItem[]> } | null = null;
let deep: { size: number; items: Promise<chrome.history.HistoryItem[]> } | null = null;

const DEEP_STEP = 5000;
const OLDER_GROUP = "Older";

/**
 * Loads the most recently visited pages of the last 30 days, newest first.
 * Asking Chrome for thousands of pages is the slow part of /history, so
 * the list is kept for ten minutes and kept up to date as you browse
 * (see watchHistory) instead of being loaded again after every visit.
 */
function recentPages(): Promise<chrome.history.HistoryItem[]> {
  if (!pool || Date.now() - pool.at > POOL_TTL_MS) {
    const items = chrome.history.search({ text: "", startTime: Date.now() - HISTORY_DAYS * DAY_MS, maxResults: HISTORY_POOL_SIZE });
    pool = { at: Date.now(), items };
    items.catch(() => {
      if (pool?.items === items) pool = null;
    });
  }
  return pool.items;
}

/**
 * Starts loading the history list in the background, so it is ready, or
 * nearly, by the time /history asks for it. Called when the palette opens.
 */
export function warmHistory(): void {
  void recentPages().catch(() => {});
}

/**
 * Forgets the cached history list, so the next search loads it again.
 */
function dropPool(): void {
  pool = null;
  deep = null;
}

/**
 * Loads all of history, newest first, at least `size` pages deep: the
 * pages you scroll or search into past the last 30 days. Grows in steps of
 * 5000 pages and is kept up to date like the recent list. Tells whether
 * Chrome has no more pages than these.
 */
async function deepPages(size: number): Promise<{ pages: chrome.history.HistoryItem[]; done: boolean }> {
  if (!deep || deep.size < size) {
    const want = Math.max(size, (deep?.size ?? 0) + DEEP_STEP);
    const items = chrome.history.search({ text: "", startTime: 0, maxResults: want });
    deep = { size: want, items };
    items.catch(() => {
      if (deep?.items === items) deep = null;
    });
  }
  const { size: loaded, items } = deep;
  const pages = await items;
  return { pages, done: pages.length < loaded };
}

/**
 * Changes the cached history list, if one is loaded, without asking
 * Chrome for all of it again.
 */
function updatePool(change: (pages: chrome.history.HistoryItem[]) => chrome.history.HistoryItem[]): void {
  if (pool) pool.items = pool.items.then(change);
  if (deep) deep.items = deep.items.then(change);
}

/**
 * Moves a visited page to the top of the cached list with its new visit
 * time and count, keeping the title it had when Chrome does not know the
 * new one yet.
 */
function onVisited(page: chrome.history.HistoryItem): void {
  if (!page.url) return;
  updatePool((pages) => {
    const old = pages.find((p) => p.url === page.url);
    const merged = { ...old, ...page, title: page.title || old?.title || "" };
    return [merged, ...pages.filter((p) => p.url !== page.url)].slice(0, HISTORY_POOL_SIZE);
  });
}

/**
 * Takes removed pages out of the cached list, or forgets the whole list
 * when all history was cleared.
 */
function onVisitRemoved(removed: chrome.history.RemovedResult): void {
  if (removed.allHistory) return dropPool();
  forgetPages(removed.urls ?? []);
}

/**
 * Takes pages out of the cached list right away, so a search run just
 * after removing them no longer lists them.
 */
function forgetPages(urls: string[]): void {
  const gone = new Set(urls);
  updatePool((pages) => pages.filter((p) => !gone.has(p.url ?? "")));
}

/**
 * Fills in a page's title in the cached list once its tab knows it, since
 * a visit is often reported before the page has loaded its title.
 */
function onTabUpdated(_tabId: number, change: chrome.tabs.OnUpdatedInfo, tab: chrome.tabs.Tab): void {
  if (!change.title || !tab.url) return;
  const { url } = tab;
  const title = change.title;
  updatePool((pages) => pages.map((p) => (p.url === url && p.title !== title ? { ...p, title } : p)));
}

/**
 * Names the day a visit happened for group headers: "Today", "Yesterday",
 * or the date written out, such as "Monday 7 December", relative to now.
 */
export function dayLabel(time: number, now: number = Date.now()): string {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (time >= start.getTime()) return "Today";
  if (time >= start.getTime() - DAY_MS) return "Yesterday";
  return new Date(time).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
}

/**
 * Formats a visit's time of day for the right side of its row.
 */
function timeOfDay(time: number): string {
  return new Date(time).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

/**
 * Converts a history entry into a palette row, keyed by its URL.
 */
function toItem(entry: chrome.history.HistoryItem, detail: string, group: string | undefined, positions?: number[][]): ResultItem {
  const url = entry.url ?? "";
  return urlRow({ id: url, providerId: HISTORY_PROVIDER_ID, title: entry.title ?? "", url, detail, group }, positions);
}

interface Entry {
  page: chrome.history.HistoryItem;
  positions?: number[][];
  group?: string;
}

/**
 * Turns folded history entries into palette rows, building rows only for
 * the first `limit` results and the pages of their stacks (up to 200 per
 * stack), not for every page in history. A stack becomes one row titled
 * with the stack's name, saying how many pages it holds (or, while
 * searching, how many match) and which one is on top, with the icon of
 * that page. With "Stack when more than 3 pages", smaller stacks are
 * marked to start open.
 */
function stackRows(
  folded: Folded<Entry>[],
  limit: number,
  searching: boolean,
  mode: HistoryStackMode,
  toRow: (entry: Entry) => ResultItem,
): ResultItem[] {
  return folded.slice(0, limit).map((f) => {
    if (f.kind === "item") return toRow(f.item);
    const top = toRow(f.items[0]);
    const n = f.items.length;
    const count = searching ? (n === 1 ? "1 match" : `${n} matches`) : n === 1 ? "1 page" : `${n} pages`;
    return {
      ...top,
      id: `${STACK_ID_PREFIX}${f.key}`,
      title: f.name,
      titleMatches: [],
      subtitle: `${count} · ${searching ? "best" : "newest"}: ${top.title}`,
      subtitleMatches: [],
      detail: undefined,
      detailMatches: [],
      favoriteKey: undefined,
      stack: { name: f.name, count: n, items: f.items.slice(0, MAX_STACK_ROWS).map(toRow), startOpen: mode === "several" && n < STACK_FOLD_MIN },
    };
  });
}

/**
 * Returns dayLabel with the labels remembered per calendar day, since
 * formatting a date is slow and thousands of pages share a few dozen days.
 */
function dayLabels(now: number): (time: number) => string {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const today = start.getTime();
  const seen = new Map<number, string>();
  return (time) => {
    const day = Math.floor((today - time) / DAY_MS);
    let label = seen.get(day);
    if (label === undefined) {
      label = dayLabel(time, now);
      seen.set(day, label);
    }
    return label;
  };
}

/**
 * Suggests a stack name for a page: its host name without "www.", such as
 * "github.com".
 */
function hostName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * Adds an exclude filter from the Hide pages like this prompt: checks that
 * it is a valid regular expression, saves it after the filters there are
 * (once), and says how many recent pages it hides.
 */
async function addExclude(value: string | undefined): Promise<string> {
  const pattern = (value ?? "").trim().slice(0, MAX_EXCLUDE_LENGTH);
  if (!pattern) throw new Error("Write a regular expression for the addresses to hide.");
  const [compiled] = compileExcludes([pattern]);
  if (!compiled.regex) throw new Error(`Not a valid regular expression: ${compiled.error}`);
  const settings = await loadSettings();
  if (!settings.historyExcludes.includes(pattern)) {
    if (settings.historyExcludes.length >= MAX_HISTORY_EXCLUDES) throw new Error(`You already have ${MAX_HISTORY_EXCLUDES} filters, the most there can be.`);
    await saveSettings({ historyExcludes: [...settings.historyExcludes, pattern] });
  }
  const regex = compiled.regex;
  const hidden = (await recentPages()).filter((p) => p.url && regex.test(p.url)).length;
  return `Hiding ${hidden === 1 ? "1 page" : `${hidden} pages`} matching ${pattern}`;
}

/**
 * Adds a stack from the Create stack form: checks the pattern (one is
 * needed, and a regular expression must compile), saves it after the
 * stacks there are, and says how many recent pages it gathers.
 */
async function createStack(value: string | undefined): Promise<string> {
  const [rule] = normalizeStackRules([value ? JSON.parse(value) : null]);
  if (!rule) throw new Error("Write the start of a URL or a regular expression to stack by.");
  const [compiled] = compileStackRules([rule]);
  if (compiled.error) throw new Error(`Not a valid regular expression: ${compiled.error}`);
  const settings = await loadSettings();
  if (settings.historyStacks.length >= MAX_HISTORY_STACKS) throw new Error(`You already have ${MAX_HISTORY_STACKS} stacks, the most there can be.`);
  await saveSettings({ historyStacks: [...settings.historyStacks, rule] });
  const pages = (await recentPages()).filter((p) => p.url && stackOf(p.url, [compiled])).length;
  return `Created stack “${rule.name}” with ${pages === 1 ? "1 page" : `${pages} pages`}`;
}

/**
 * Lists visited pages grouped by day, newest first; typing ranks the last
 * 30 days of history with the sort strategy chosen in the History settings
 * (Frecency, Best match, URL first or Most recent). Pages whose URL
 * matches one of the History exclude filters are left out, and pages
 * matching a History stack fold into one row per stack (per day, before
 * you type), placed where its first page would be.
 *
 * Returns up to `limit` rows and whether there are more, so the palette
 * can load more as you scroll. Past the last 30 days it loads older
 * history from Chrome, 5000 pages at a time: before you type, older days
 * simply follow; while typing, older matches come after every match from
 * the last 30 days, under an "Older" header.
 */
async function search(query: string, limit: number): Promise<SearchResult> {
  const [recent, settings] = await Promise.all([recentPages(), loadSettings()]);
  const excluded = excludeTest(settings.historyExcludes);
  const rules = settings.historyStackMode === "never" ? [] : compileStackRules(settings.historyStacks).filter((r) => r.matcher);
  const own = chrome.runtime.getURL("");
  const keep = (p: chrome.history.HistoryItem): boolean => !!p.url && !p.url.startsWith(own) && !excluded(p.url);
  const terms = splitTerms(query);
  const label = dayLabels(Date.now());
  const fold = (entries: Entry[]): Folded<Entry>[] =>
    foldIntoStacks(entries, (e) => e.page.url ?? "", (e) => e.group, rules);
  const rows = (folded: Folded<Entry>[], toRow: (e: Entry) => ResultItem): ResultItem[] =>
    stackRows(folded, limit, terms.length > 0, settings.historyStackMode, toRow);

  if (terms.length === 0) {
    const toRow = (e: Entry): ResultItem => toItem(e.page, timeOfDay(e.page.lastVisitTime ?? 0), e.group);
    const entriesOf = (pages: chrome.history.HistoryItem[]): Entry[] =>
      pages.filter(keep).map((page) => ({ page, group: label(page.lastVisitTime ?? 0) }));
    let folded = fold(entriesOf(recent));
    let done = false;
    let size = recent.length;
    while (folded.length <= limit && !done) {
      size += DEEP_STEP;
      const result = await deepPages(size);
      done = result.done;
      folded = fold(entriesOf(result.pages));
    }
    return { items: rows(folded, toRow), more: folded.length > limit || !done };
  }

  const toRow = (e: Entry): ResultItem => toItem(e.page, label(e.page.lastVisitTime ?? 0), e.group, e.positions);
  const rank = (pages: chrome.history.HistoryItem[], group?: string): Entry[] =>
    rankHistory(pages.filter(keep), terms, settings.historySort, pages.length).map(({ item: page, positions }) => ({ page, positions, group }));
  const recentFolded = fold(rank(recent));
  if (recentFolded.length > limit) return { items: rows(recentFolded, toRow), more: true };
  const recentUrls = new Set(recent.map((p) => p.url));
  let olderFolded: Folded<Entry>[] = [];
  let done = false;
  let size = recent.length;
  while (recentFolded.length + olderFolded.length <= limit && !done) {
    size += DEEP_STEP;
    const result = await deepPages(size);
    done = result.done;
    olderFolded = fold(rank(result.pages.filter((p) => !recentUrls.has(p.url)), OLDER_GROUP));
  }
  const all = [...recentFolded, ...olderFolded];
  return { items: rows(all, toRow), more: all.length > limit || !done };
}

/**
 * Lists every favorite page for the Favorites group, under the title it
 * had when it was marked, whether or not it is in recent history.
 */
async function favorites(favs: Favorite[], limit: number): Promise<ResultItem[]> {
  return favs
    .map((f) => ({ f, url: urlOfFavoriteKey(f.key) }))
    .filter((x): x is { f: Favorite; url: string } => !!x.url)
    .slice(0, limit)
    .map(({ f, url }) => toItem({ id: url, url, title: f.title }, "", undefined));
}

/**
 * Keeps the cached history list fresh when pages are visited or removed.
 */
export function watchHistory(): void {
  chrome.history.onVisited.addListener(onVisited);
  chrome.history.onVisitRemoved.addListener(onVisitRemoved);
  chrome.tabs.onUpdated.addListener(onTabUpdated);
}

/**
 * The built-in /history command: searches recently visited pages, opens
 * the chosen one, and offers page actions in the ⌘K menu.
 */
export const historyProvider: Provider = {
  id: HISTORY_PROVIDER_ID,
  label: "History",
  prefix: HISTORY_PREFIX,
  placeholder: "Search history",
  emptyText: "No pages visited in the last 30 days.",
  search,
  favorites,

  /**
   * Opens the page in the tab, new tab or new window the keys asked for.
   */
  async open(item, mode, ctx) {
    await openUrl(item.id, mode, ctx);
  },

  /**
   * Lists the page actions for the ⌘K menu.
   */
  async actions(item): Promise<ActionDef[]> {
    if (item.stack) return [];
    return [
      copyUrlAction(item.id),
      await bookmarkPageAction("Bookmark page", item.title, item.id),
      {
        id: "exclude",
        label: "Hide pages like this…",
        kind: "prompt",
        initialValue: excludePatternFor(item.id),
        placeholder: "Regular expression for the addresses to hide",
        note: "Shorten it to hide more pages, such as everything under a path. Ignores case; manage filters on the History settings tab.",
        keepValue: true,
        removesItem: true,
      },
      {
        id: "stack",
        label: "Create stack…",
        kind: "form",
        stackForm: { title: "Create stack", name: hostName(item.id), pattern: item.id, match: "prefix" },
      },
      { id: "remove", label: "Remove from history", kind: "run", busyLabel: "Removing…", danger: true },
    ];
  },

  /**
   * Lists the ⌘K action for several picked pages: removing them all from
   * Chrome's history, after a confirmation.
   */
  async bulkActions(items): Promise<ActionDef[]> {
    const n = items.length;
    const label = `Remove ${n === 1 ? "1 page" : `${n} pages`} from history`;
    return [{ id: "remove", label, kind: "confirm", confirmLabel: label, danger: true, removesItem: true }];
  },

  /**
   * Removes every visit to the picked pages from Chrome's history and says
   * how many were removed.
   */
  async runBulkAction(items, actionId) {
    if (actionId !== "remove") throw unknownAction(actionId);
    const urls = [...new Set(items.map((i) => i.id))];
    await Promise.all(urls.map((url) => chrome.history.deleteUrl({ url })));
    forgetPages(urls);
    return `Removed ${urls.length === 1 ? "1 page" : `${urls.length} pages`} from history`;
  },

  /**
   * Runs a page action: save the bookmark form (adding the page, or
   * editing its existing bookmark), create a stack from the Create stack
   * form, hide pages like it with an exclude filter, or remove every visit
   * to it from Chrome's history. Returns the confirmation to show.
   */
  async runAction(item, actionId, value) {
    const bookmarked = await runBookmarkPageAction(actionId, value, item.id);
    if (bookmarked) return bookmarked;
    if (actionId === "stack") return createStack(value);
    if (actionId === "exclude") return addExclude(value);
    if (actionId === "remove") {
      await chrome.history.deleteUrl({ url: item.id });
      forgetPages([item.id]);
      return "Removed from history";
    }
    throw unknownAction(actionId);
  },
};
