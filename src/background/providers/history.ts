import { BUILTIN_PREFIXES } from "../../shared/commands";
import { urlOfFavoriteKey, type Favorite } from "../../shared/favorites";
import { splitTerms } from "../../shared/fuzzy";
import { rankHistory } from "../../shared/history-rank";
import { compileExcludes, excludePatternFor, excludeTest, HISTORY_DAYS, HISTORY_POOL_SIZE, MAX_EXCLUDE_LENGTH, MAX_HISTORY_EXCLUDES } from "../../shared/history-filters";
import { compileStackRules, foldIntoStacks, MAX_HISTORY_STACKS, normalizeStackRules, STACK_FOLD_MIN, stackOf, type Folded, type HistoryStackMode } from "../../shared/history-stacks";
import { loadSettings, saveSettings } from "../../shared/settings";
import type { ActionDef, Provider, ResultItem } from "../../shared/types";
import { openUrl } from "../open";
import { bookmarkPageAction, runBookmarkPageAction } from "./bookmarks";
import { copyUrlAction, unknownAction, urlRow } from "./rows";

const HISTORY_PROVIDER_ID = "builtin:history";
const HISTORY_PREFIX = BUILTIN_PREFIXES[1];

const POOL_TTL_MS = 60_000;
const MAX_STACK_ROWS = 200;
const STACK_ID_PREFIX = "stack:";
const DAY_MS = 86_400_000;

let pool: { at: number; items: Promise<chrome.history.HistoryItem[]> } | null = null;

/**
 * Loads the most recently visited pages of the last 30 days, newest first,
 * keeping the list for a minute so typing does not ask Chrome again on
 * every key. Visits and removals clear it.
 */
function recentPages(): Promise<chrome.history.HistoryItem[]> {
  if (!pool || Date.now() - pool.at > POOL_TTL_MS) {
    pool = {
      at: Date.now(),
      items: chrome.history.search({ text: "", startTime: Date.now() - HISTORY_DAYS * DAY_MS, maxResults: HISTORY_POOL_SIZE }),
    };
  }
  return pool.items;
}

/**
 * Forgets the cached history list, so the next search sees new visits and
 * removals.
 */
function dropPool(): void {
  pool = null;
}

/**
 * Names the day a visit happened for group headers: "Today", "Yesterday",
 * or a short date such as "Mon 7 Dec", relative to now.
 */
export function dayLabel(time: number, now: number = Date.now()): string {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (time >= start.getTime()) return "Today";
  if (time >= start.getTime() - DAY_MS) return "Yesterday";
  return new Date(time).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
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

/**
 * Turns folded history rows into palette rows. A stack becomes one row
 * titled with the stack's name, saying how many pages it holds (or, while
 * searching, how many match) and which one is on top, with the icon of
 * that page. It carries those pages (up to 200) for the palette to show
 * when it is expanded. With "Stack when more than 3 pages", smaller
 * stacks are marked to start open.
 */
function stackRows(folded: Folded<ResultItem>[], limit: number, searching: boolean, mode: HistoryStackMode): ResultItem[] {
  return folded.slice(0, limit).map((f) => {
    if (f.kind === "item") return f.item;
    const [top] = f.items;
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
      stack: { name: f.name, count: n, items: f.items.slice(0, MAX_STACK_ROWS), startOpen: mode === "several" && n < STACK_FOLD_MIN },
    };
  });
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
 * Lists recently visited pages grouped by day, newest first; typing ranks
 * the last 30 days of history with the sort strategy chosen in the History
 * settings (Frecency, Best match, URL first or Most recent). Pages whose
 * URL matches one of the History exclude filters are left out, and pages
 * matching a History stack fold into one row per stack (per day, before
 * you type), placed where its first page would be.
 */
async function search(query: string, limit: number): Promise<ResultItem[]> {
  const [all, settings] = await Promise.all([recentPages(), loadSettings()]);
  const excluded = excludeTest(settings.historyExcludes);
  const rules = settings.historyStackMode === "never" ? [] : compileStackRules(settings.historyStacks).filter((r) => r.matcher);
  const pages = all.filter((p) => p.url && !p.url.startsWith(chrome.runtime.getURL("")) && !excluded(p.url));
  const terms = splitTerms(query);
  const fold = (rows: ResultItem[]): ResultItem[] =>
    stackRows(foldIntoStacks(rows, (r) => r.id, (r) => r.group, rules), limit, terms.length > 0, settings.historyStackMode);
  if (terms.length === 0) {
    const rows = (rules.length ? pages : pages.slice(0, limit)).map((p) => {
      const at = p.lastVisitTime ?? 0;
      return toItem(p, timeOfDay(at), dayLabel(at));
    });
    return fold(rows);
  }
  const ranked = rankHistory(pages, terms, settings.historySort, rules.length ? pages.length : limit);
  return fold(ranked.map(({ item: page, positions }) => toItem(page, dayLabel(page.lastVisitTime ?? 0), undefined, positions)));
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
  chrome.history.onVisited.addListener(dropPool);
  chrome.history.onVisitRemoved.addListener(dropPool);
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
      dropPool();
      return "Removed from history";
    }
    throw unknownAction(actionId);
  },
};
