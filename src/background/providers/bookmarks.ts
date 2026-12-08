import { matchFields, splitTerms } from "../../shared/fuzzy";
import type { Provider, ResultItem } from "../../shared/types";
import { openUrl } from "../open";
import { loadRecent, recordOpen, type RecentOpen } from "./recent";

export interface BookmarkEntry {
  id: string;
  title: string;
  url: string;
  displayUrl: string;
  path: string;
  dateAdded: number;
}

const PROVIDER_ID = "bookmarks";
const TITLE_WEIGHT = 1;
const URL_WEIGHT = 0.6;
const PATH_WEIGHT = 0.45;
const RECENT_LIMIT = 10;

let cache: Promise<BookmarkEntry[]> | null = null;

/**
 * Strips the scheme and a leading "www." so URLs read cleanly in the result
 * row and match what people type ("github.com/..." rather than "https://").
 */
export function toDisplayUrl(url: string): string {
  return url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
}

/**
 * Walks the bookmark tree depth-first and flattens it into searchable
 * entries, each carrying its folder path ("Bookmarks Bar / Work"). Skips
 * bookmarklets, because MV3 extensions cannot run javascript: URLs.
 */
function flatten(nodes: chrome.bookmarks.BookmarkTreeNode[], path: string[], out: BookmarkEntry[]): void {
  for (const node of nodes) {
    if (node.url) {
      if (node.url.startsWith("javascript:")) continue;
      out.push({
        id: node.id,
        title: node.title || toDisplayUrl(node.url),
        url: node.url,
        displayUrl: toDisplayUrl(node.url),
        path: path.join(" / "),
        dateAdded: node.dateAdded ?? 0,
      });
    } else if (node.children) {
      flatten(node.children, node.title ? [...path, node.title] : path, out);
    }
  }
}

/**
 * Returns the flattened bookmark list, loading it from Chrome on first use
 * and reusing it until a bookmark event invalidates it.
 */
function getEntries(): Promise<BookmarkEntry[]> {
  cache ??= chrome.bookmarks.getTree().then((tree) => {
    const out: BookmarkEntry[] = [];
    flatten(tree, [], out);
    return out;
  });
  return cache;
}

/**
 * Drops the cached bookmark list so the next search reloads it.
 */
function invalidate(): void {
  cache = null;
}

/**
 * Subscribes to every bookmark change event so the cache never serves stale
 * titles, URLs or folder paths.
 */
export function watchBookmarks(): void {
  chrome.bookmarks.onCreated.addListener(invalidate);
  chrome.bookmarks.onRemoved.addListener(invalidate);
  chrome.bookmarks.onChanged.addListener(invalidate);
  chrome.bookmarks.onMoved.addListener(invalidate);
  chrome.bookmarks.onChildrenReordered.addListener(invalidate);
  chrome.bookmarks.onImportEnded.addListener(invalidate);
}

/**
 * Builds the extension-served favicon URL for a page, which works from both
 * the content-script overlay and the fallback window.
 */
function faviconUrl(pageUrl: string): string {
  const u = new URL(chrome.runtime.getURL("/_favicon/"));
  u.searchParams.set("pageUrl", pageUrl);
  u.searchParams.set("size", "32");
  return u.toString();
}

/**
 * Converts a bookmark plus its match positions into a palette row.
 */
function toItem(entry: BookmarkEntry, positions: number[][] = [[], [], []]): ResultItem {
  return {
    id: entry.id,
    providerId: PROVIDER_ID,
    title: entry.title,
    subtitle: entry.displayUrl,
    detail: entry.path,
    iconUrl: faviconUrl(entry.url),
    titleMatches: positions[0],
    subtitleMatches: positions[1],
    detailMatches: positions[2],
  };
}

/**
 * Builds the empty-query list: bookmarks opened through Konkord Commander, newest first,
 * then the most recently added bookmarks to fill up to the limit. Skips
 * bookmarks that no longer exist, duplicates, and the page currently open.
 */
export function pickRecent(
  entries: BookmarkEntry[],
  recent: RecentOpen[],
  currentUrl: string | undefined,
  limit: number,
): BookmarkEntry[] {
  const current = currentUrl ? toDisplayUrl(currentUrl) : undefined;
  const byId = new Map(entries.map((e) => [e.id, e]));
  const seen = new Set<string>();
  const out: BookmarkEntry[] = [];
  const take = (entry: BookmarkEntry | undefined): void => {
    if (!entry || out.length >= limit || seen.has(entry.id) || entry.displayUrl === current) return;
    seen.add(entry.id);
    out.push(entry);
  };
  for (const r of recent) take(byId.get(r.id));
  for (const e of [...entries].sort((a, b) => b.dateAdded - a.dateAdded)) take(e);
  return out;
}

export const bookmarksProvider: Provider = {
  id: PROVIDER_ID,
  label: "Bookmarks",
  placeholder: "Search bookmarks",

  /**
   * Fuzzy-searches title, URL and folder path. Every query term must match
   * one of them; title hits weigh most. An empty query lists the ten
   * bookmarks most recently opened through Konkord Commander, topped up with recently
   * added ones, leaving out the page currently open.
   */
  async search(query, limit, ctx) {
    const entries = await getEntries();
    const terms = splitTerms(query);
    if (terms.length === 0) {
      const recent = await loadRecent();
      return pickRecent(entries, recent, ctx.currentUrl, Math.min(limit, RECENT_LIMIT)).map((e) => toItem(e));
    }
    const scored: { entry: BookmarkEntry; score: number; positions: number[][] }[] = [];
    for (const entry of entries) {
      const m = matchFields(terms, [
        { text: entry.title, weight: TITLE_WEIGHT },
        { text: entry.displayUrl, weight: URL_WEIGHT },
        { text: entry.path, weight: PATH_WEIGHT },
      ]);
      if (m) scored.push({ entry, score: m.score, positions: m.positions });
    }
    scored.sort((a, b) => b.score - a.score || b.entry.dateAdded - a.entry.dateAdded);
    return scored.slice(0, limit).map((s) => toItem(s.entry, s.positions));
  },

  /**
   * Opens a bookmark by looking its URL up by id in the cache instead of
   * trusting a URL sent from the page, records it as recently opened, then
   * hands off to the shared opener.
   */
  async open(item, mode, ctx) {
    const entry = (await getEntries()).find((e) => e.id === item.id);
    if (!entry) return;
    await recordOpen(entry.id);
    await openUrl(entry.url, mode, ctx);
  },
};
