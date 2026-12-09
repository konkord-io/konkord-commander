import { matchFields, splitTerms } from "../../shared/fuzzy";
import type { Provider, ResultItem } from "../../shared/types";
import { faviconUrl } from "../favicon";
import { openUrl } from "../open";
import { loadRecent, recordOpen, type RecentOpen } from "./recent";

export interface BookmarkEntry {
  id: string;
  title: string;
  url: string;
  displayUrl: string;
  path: string;
  folderIds: string[];
  dateAdded: number;
}

export interface BookmarksProviderOptions {
  id: string;
  label: string;
  prefix?: string;
  folderIds?: string[];
}

export const DEFAULT_PROVIDER_ID = "bookmarks";
const TITLE_WEIGHT = 1;
const URL_WEIGHT = 0.6;
const PATH_WEIGHT = 0.45;
const RECENT_LIMIT = 10;

let cache: Promise<BookmarkEntry[]> | null = null;

/**
 * Turns what someone typed into a bookmark URL: keeps an explicit scheme,
 * adds https:// when there is none, and throws when the result is not a
 * valid URL.
 */
export function normalizeUrl(input: string): string {
  const value = input.trim();
  if (!value) throw new Error("Enter a URL");
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) && !/^[^:/]+:\d/.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    if ((url.protocol === "http:" || url.protocol === "https:") && !url.hostname.includes(".") && url.hostname !== "localhost") {
      throw new Error("bad host");
    }
    return url.href;
  } catch {
    throw new Error(`“${value}” is not a valid URL`);
  }
}

/**
 * Strips the scheme and a leading "www." so URLs read cleanly in the result
 * row and match what people type ("github.com/..." rather than "https://").
 */
export function toDisplayUrl(url: string): string {
  return url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
}

/**
 * Walks the bookmark tree depth-first and flattens it into searchable
 * entries, each carrying its folder path ("Bookmarks Bar / Work") and the
 * ids of every folder above it, which folder-scoped commands filter on.
 * Skips bookmarklets, because MV3 extensions cannot run javascript: URLs.
 */
function flatten(
  nodes: chrome.bookmarks.BookmarkTreeNode[],
  path: string[],
  folderIds: string[],
  out: BookmarkEntry[],
): void {
  for (const node of nodes) {
    if (node.url) {
      if (node.url.startsWith("javascript:")) continue;
      out.push({
        id: node.id,
        title: node.title || toDisplayUrl(node.url),
        url: node.url,
        displayUrl: toDisplayUrl(node.url),
        path: path.join(" / "),
        folderIds,
        dateAdded: node.dateAdded ?? 0,
      });
    } else if (node.children) {
      flatten(node.children, node.title ? [...path, node.title] : path, [...folderIds, node.id], out);
    }
  }
}

/**
 * Tells whether a bookmark sits inside one of the given folders, at any
 * depth. An empty scope means every bookmark.
 */
export function inScope(entry: BookmarkEntry, scope: string[]): boolean {
  return scope.length === 0 || entry.folderIds.some((f) => scope.includes(f));
}

/**
 * Returns the flattened bookmark list, loading it from Chrome on first use
 * and reusing it until a bookmark event invalidates it.
 */
function getEntries(): Promise<BookmarkEntry[]> {
  cache ??= chrome.bookmarks.getTree().then((tree) => {
    const out: BookmarkEntry[] = [];
    flatten(tree, [], [], out);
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
 * Converts a bookmark plus its match positions into a palette row owned by
 * the given provider.
 */
function toItem(providerId: string, entry: BookmarkEntry, positions: number[][] = [[], [], []]): ResultItem {
  return {
    id: entry.id,
    providerId,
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
 * bookmarks that no longer exist and duplicates.
 */
export function pickRecent(entries: BookmarkEntry[], recent: RecentOpen[], limit: number): BookmarkEntry[] {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const seen = new Set<string>();
  const out: BookmarkEntry[] = [];
  /**
   * Adds a bookmark to the result unless it is missing, already listed, or
   * the limit is reached.
   */
  const take = (entry: BookmarkEntry | undefined): void => {
    if (!entry || out.length >= limit || seen.has(entry.id)) return;
    seen.add(entry.id);
    out.push(entry);
  };
  for (const r of recent) take(byId.get(r.id));
  for (const e of [...entries].sort((a, b) => b.dateAdded - a.dateAdded)) take(e);
  return out;
}

/**
 * Creates a bookmarks provider. Without folders it searches every bookmark
 * (the default, prefix-less search); with folders, as configured for a
 * custom command such as /w, it only searches inside those folders. All
 * bookmark providers share one cached bookmark list.
 */
export function createBookmarksProvider(options: BookmarksProviderOptions): Provider {
  const scope = options.folderIds ?? [];

  /**
   * Returns the cached bookmarks this provider may show.
   */
  const scoped = async (): Promise<BookmarkEntry[]> => (await getEntries()).filter((e) => inScope(e, scope));

  return {
    id: options.id,
    label: options.label,
    prefix: options.prefix,
    placeholder: scope.length ? `Search ${options.label}` : "Search bookmarks",

    /**
     * Fuzzy-searches title, URL and folder path. Every query term must
     * match one of them; title hits weigh most. An empty query lists the
     * ten bookmarks most recently opened through Konkord Commander, topped
     * up with recently added ones.
     */
    async search(query, limit) {
      const entries = await scoped();
      const terms = splitTerms(query);
      if (terms.length === 0) {
        const recent = await loadRecent();
        return pickRecent(entries, recent, Math.min(limit, RECENT_LIMIT)).map((e) => toItem(options.id, e));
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
      return scored.slice(0, limit).map((s) => toItem(options.id, s.entry, s.positions));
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

    /**
     * Lists what can be done to a bookmark from the ⌘K menu, pre-filling
     * the prompts with its current title and URL.
     */
    async actions(item) {
      const entry = (await getEntries()).find((e) => e.id === item.id);
      if (!entry) return [];
      return [
        { id: "rename", label: "Rename", kind: "prompt", initialValue: entry.title, placeholder: "Bookmark name" },
        { id: "editUrl", label: "Edit URL", kind: "prompt", initialValue: entry.url, placeholder: "https://…" },
        { id: "copyUrl", label: "Copy URL", kind: "copy", text: entry.url },
        { id: "delete", label: "Delete", kind: "confirm", confirmLabel: `Delete “${entry.title}”`, confirmHint: "Delete", removesItem: true, danger: true },
      ];
    },

    /**
     * Applies a ⌘K action to the bookmark through Chrome's bookmarks API and
     * drops the cache so the next search shows the change.
     */
    async runAction(item, actionId, value) {
      if (actionId === "rename") {
        const title = (value ?? "").trim();
        if (!title) throw new Error("Enter a name");
        await chrome.bookmarks.update(item.id, { title });
      } else if (actionId === "editUrl") {
        await chrome.bookmarks.update(item.id, { url: normalizeUrl(value ?? "") });
      } else if (actionId === "delete") {
        await chrome.bookmarks.remove(item.id);
      } else {
        throw new Error(`Unknown action ${actionId}`);
      }
      invalidate();
    },
  };
}

export const bookmarksProvider = createBookmarksProvider({ id: DEFAULT_PROVIDER_ID, label: "Bookmarks" });
