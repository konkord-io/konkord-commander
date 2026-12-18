import { rankByFields, splitTerms, TITLE_WEIGHT, URL_WEIGHT } from "../../shared/fuzzy";
import type { ActionDef, Provider, ResultItem } from "../../shared/types";
import { faviconUrl } from "../../shared/favicon";
import { canBeFavorite, urlFavoriteKey, urlOfFavoriteKey } from "../../shared/favorites";
import { editBookmarkForm, newBookmarkForm, parseFormValue, rememberFolder } from "../bookmark-form";
import { getTab, openUrl } from "../open";
import { loadRecent, recordOpen, type RecentOpen } from "./recent";
import { copyUrlAction, resultItem, unknownAction } from "./rows";

export interface BookmarkEntry {
  id: string;
  title: string;
  url: string;
  path: string;
  folderIds: string[];
  folderTitles: string[];
  barPrefix?: number;
  dateAdded: number;
}

interface BookmarksProviderOptions {
  id: string;
  label: string;
  prefix?: string;
  folderIds?: string[];
  grouped?: boolean;
}

const DEFAULT_PROVIDER_ID = "bookmarks";
const PATH_WEIGHT = 0.45;
const RECENT_LIMIT = 10;
const BROWSE_LIMIT = 300;
const ACTIONS_GROUP = "Actions";
const RECENT_GROUP = "Recents";
const ADD_CURRENT_ID = "action:add-current";
const NEW_ID = "action:new";
const EDIT_PREFIX = "action:edit:";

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
 * Shortens a URL to a readable name ("github.com/acme" rather than
 * "https://www.github.com/acme/") for bookmarks that have no title; result
 * rows still show the full URL.
 */
export function toDisplayUrl(url: string): string {
  return url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
}

/**
 * Walks the bookmark tree depth-first and flattens it into searchable
 * entries, each carrying its folder path ("Bookmarks Bar / Work") and the
 * ids and titles of every folder above it, outermost first, which
 * folder-scoped commands filter and group on. Bookmarks below the
 * bookmarks bar also note how long the path's leading "Bookmarks bar / "
 * is, so the palette can drop it when the path does not fit. Skips
 * bookmarklets, because MV3 extensions cannot run javascript: URLs.
 */
function flatten(
  nodes: chrome.bookmarks.BookmarkTreeNode[],
  path: string[],
  folderIds: string[],
  out: BookmarkEntry[],
  folderTitles: string[] = [],
  inBar = false,
): void {
  for (const node of nodes) {
    if (node.url) {
      if (node.url.startsWith("javascript:")) continue;
      const entry: BookmarkEntry = {
        id: node.id,
        title: node.title || toDisplayUrl(node.url),
        url: node.url,
        path: path.join(" / "),
        folderIds,
        folderTitles,
        dateAdded: node.dateAdded ?? 0,
      };
      if (inBar && path.length > 1) entry.barPrefix = path[0].length + 3;
      out.push(entry);
    } else if (node.children) {
      const isBar = path.length === 0 && (node.folderType === "bookmarks-bar" || node.id === "1");
      flatten(node.children, node.title ? [...path, node.title] : path, [...folderIds, node.id], out, [...folderTitles, node.title], inBar || isBar);
    }
  }
}

/**
 * Names the folder group a bookmark belongs to in a folder-scoped command:
 * its folder path below the outermost chosen folder ("Styx platform ›
 * Prod"), or the chosen folder's own name for bookmarks directly in it.
 */
export function folderHeading(entry: BookmarkEntry, scope: string[]): string {
  const top = entry.folderIds.findIndex((id) => scope.includes(id));
  const start = top < 0 ? 0 : top;
  const below = entry.folderTitles.slice(start + 1).filter(Boolean);
  return below.length ? below.join(" › ") : entry.folderTitles[start] || entry.path;
}

/**
 * Puts items with the same key next to each other without otherwise
 * changing their order: groups come in the order of their first item, so
 * the group holding the best match comes first.
 */
export function groupInOrder<T>(items: T[], key: (item: T) => string): T[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = groups.get(k);
    if (list) list.push(item);
    else groups.set(k, [item]);
  }
  return [...groups.values()].flat();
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
 * the given provider, under the given group header when there is one.
 */
function toItem(providerId: string, entry: BookmarkEntry, positions?: number[][], group?: string): ResultItem {
  const item = resultItem(
    {
      id: entry.id,
      providerId,
      title: entry.title,
      subtitle: entry.url,
      detail: entry.path,
      iconUrl: faviconUrl(entry.url),
      favoriteKey: canBeFavorite(entry.url) ? urlFavoriteKey(entry.url) : undefined,
    },
    positions,
  );
  if (group) item.group = group;
  if (entry.barPrefix) item.detailTrim = entry.barPrefix;
  return item;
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
 * Tells whether a page can sensibly be bookmarked from the palette: it has
 * a URL and is not the New Tab page, a blank page or an extension page.
 */
export function isBookmarkable(url: string | undefined): url is string {
  return !!url && !/^(chrome:\/\/newtab|chrome-search:|about:blank|chrome-extension:)/.test(url);
}

/**
 * Builds the Actions group shown before anything is typed: "Add current
 * site as bookmark" for the page the palette was opened on, or "Edit
 * bookmark for this page" when it is already bookmarked, then "Create new
 * bookmark". ↵ on these opens the bookmark form instead of a page.
 */
async function actionRows(providerId: string, tabId: number | undefined): Promise<ResultItem[]> {
  const rows: ResultItem[] = [];
  const tab = await getTab(tabId);
  if (isBookmarkable(tab?.url)) {
    const url = tab.url;
    const existing = (await getEntries()).find((e) => e.url === url);
    rows.push(
      resultItem({
        id: existing ? `${EDIT_PREFIX}${existing.id}` : ADD_CURRENT_ID,
        providerId,
        title: existing ? "Edit bookmark for this page" : "Add current site as bookmark",
        subtitle: existing ? `${existing.title} · ${existing.path}` : tab.title || toDisplayUrl(url),
        actionIcon: existing ? "edit" : "bookmarkAdd",
        group: ACTIONS_GROUP,
        actionId: existing ? "edit" : "add",
      }),
    );
  }
  rows.push(
    resultItem({
      id: NEW_ID,
      providerId,
      title: "Create new bookmark",
      subtitle: "Choose a name, URL and folder",
      actionIcon: "bookmarkAdd",
      group: ACTIONS_GROUP,
      actionId: "add",
    }),
  );
  return rows;
}

/**
 * Names a bookmark folder for a confirmation message, such as "Work".
 */
async function folderName(folderId: string): Promise<string> {
  const [folder] = await chrome.bookmarks.get(folderId);
  return folder?.title || "Bookmarks";
}

/**
 * Adds a bookmark from the bookmark form's value, remembers its folder for
 * the next one, drops the cache so searches show it, and says where it went.
 */
async function addBookmarkFromForm(value: string | undefined): Promise<string> {
  const form = parseFormValue(value);
  const url = normalizeUrl(form.url);
  await chrome.bookmarks.create({ parentId: form.folderId, title: form.name || toDisplayUrl(url), url });
  await rememberFolder(form.folderId);
  invalidate();
  return `Bookmarked in ${await folderName(form.folderId)}`;
}

/**
 * Saves an edited bookmark from the bookmark form's value, moving it when
 * its folder changed, drops the cache so searches show the change, and
 * says what was saved.
 */
async function saveBookmarkFromForm(id: string, value: string | undefined): Promise<string> {
  const form = parseFormValue(value);
  const url = normalizeUrl(form.url);
  await chrome.bookmarks.update(id, { title: form.name || toDisplayUrl(url), url });
  const [node] = await chrome.bookmarks.get(id);
  const moved = node.parentId !== form.folderId;
  if (moved) {
    await chrome.bookmarks.move(id, { parentId: form.folderId });
    await rememberFolder(form.folderId);
  }
  invalidate();
  return moved ? `Bookmark saved and moved to ${await folderName(form.folderId)}` : "Bookmark saved";
}

/**
 * Builds the ⌘K action that bookmarks a page from another command, such
 * as /history or /tabs: the bookmark form prefilled with the page's title
 * and URL, or the edit form when the page is already bookmarked.
 */
export async function bookmarkPageAction(label: string, title: string | undefined, url: string): Promise<ActionDef> {
  const existing = (await getEntries()).find((e) => e.url === url);
  if (existing) return { id: "editBookmark", label: "Edit bookmark", kind: "form", form: await editBookmarkForm(existing.id), icon: "edit" };
  return { id: "bookmark", label, kind: "form", form: await newBookmarkForm(label, { name: title || toDisplayUrl(url), url }), icon: "bookmarkAdd" };
}

/**
 * Runs the form behind bookmarkPageAction: adds the new bookmark, or saves
 * the edited one for the page's URL, and returns the confirmation to show.
 * Returns null for any other action, so the caller can handle its own.
 */
export async function runBookmarkPageAction(actionId: string, value: string | undefined, url: string): Promise<string | null> {
  if (actionId === "bookmark") return addBookmarkFromForm(value);
  if (actionId === "editBookmark") {
    const existing = (await getEntries()).find((e) => e.url === url);
    if (!existing) throw new Error("This bookmark no longer exists.");
    return saveBookmarkFromForm(existing.id, value);
  }
  return null;
}

/**
 * Gives the bookmark id a row stands for: its own id, or the bookmark
 * behind an "Edit bookmark for this page" row.
 */
function bookmarkIdOf(item: ResultItem): string {
  return item.id.startsWith(EDIT_PREFIX) ? item.id.slice(EDIT_PREFIX.length) : item.id;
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
     * match one of them; title hits weigh most. An empty query shows the
     * Actions group (add or edit the current page, create a bookmark),
     * then under Recents the ten bookmarks most recently opened through
     * Konkord Commander, topped up with recently added ones. A grouped
     * command instead lists all its bookmarks in folder order under folder
     * headers after the Actions, and keeps matches under their folder
     * headers, the group with the best match first.
     */
    async search(query, limit, ctx) {
      const entries = await scoped();
      const terms = splitTerms(query);
      const grouped = options.grouped && scope.length > 0;
      if (terms.length === 0) {
        const actions = await actionRows(options.id, ctx.tabId);
        if (grouped) {
          const all = groupInOrder(entries.slice(0, BROWSE_LIMIT), (e) => folderHeading(e, scope));
          return [...actions, ...all.map((e) => toItem(options.id, e, undefined, folderHeading(e, scope)))];
        }
        const recent = await loadRecent();
        return [...actions, ...pickRecent(entries, recent, Math.min(limit, RECENT_LIMIT)).map((e) => toItem(options.id, e, undefined, RECENT_GROUP))];
      }
      const ranked = rankByFields(
        entries,
        terms,
        (e) => [
          { text: e.title, weight: TITLE_WEIGHT },
          { text: e.url, weight: URL_WEIGHT },
          { text: e.path, weight: PATH_WEIGHT },
        ],
        { limit, tieBreak: (a, b) => b.dateAdded - a.dateAdded },
      );
      if (grouped) {
        return groupInOrder(ranked, (r) => folderHeading(r.item, scope)).map((r) =>
          toItem(options.id, r.item, r.positions, folderHeading(r.item, scope)),
        );
      }
      return ranked.map((r) => toItem(options.id, r.item, r.positions));
    },

    /**
     * Lists this command's bookmarks of favorite pages for the Favorites
     * group, one row per page even when it is bookmarked twice.
     */
    async favorites(favs, limit) {
      const urls = new Set(favs.map((f) => urlOfFavoriteKey(f.key)).filter(Boolean));
      if (urls.size === 0) return [];
      const seen = new Set<string>();
      const rows: ResultItem[] = [];
      for (const entry of await scoped()) {
        if (!urls.has(entry.url) || seen.has(entry.url)) continue;
        seen.add(entry.url);
        rows.push(toItem(options.id, entry));
        if (rows.length >= limit) break;
      }
      return rows;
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
     * Lists what can be done from the ⌘K menu, or by ↵ on an action row:
     * the add form for "Add current site" (prefilled with the page) and
     * "Create new bookmark", the edit form for "Edit bookmark for this
     * page", and Edit, Copy URL and Delete for a bookmark. New bookmarks
     * start in this command's folder, if it has one.
     */
    async actions(item, ctx) {
      if (item.id === ADD_CURRENT_ID) {
        const tab = await getTab(ctx.tabId);
        const page = tab?.url ? { name: tab.title ?? "", url: tab.url } : undefined;
        return [{ id: "add", label: "Add current site as bookmark", kind: "form", form: await newBookmarkForm("Add bookmark", page, scope[0]), icon: "bookmarkAdd" }];
      }
      if (item.id === NEW_ID) {
        return [{ id: "add", label: "Create new bookmark", kind: "form", form: await newBookmarkForm("New bookmark", undefined, scope[0]), icon: "bookmarkAdd" }];
      }
      if (item.id.startsWith(EDIT_PREFIX)) {
        return [{ id: "edit", label: "Edit bookmark", kind: "form", form: await editBookmarkForm(item.id.slice(EDIT_PREFIX.length)), icon: "edit" }];
      }
      const entry = (await getEntries()).find((e) => e.id === item.id);
      if (!entry) return [];
      return [
        { id: "edit", label: "Edit bookmark", kind: "form", form: await editBookmarkForm(entry.id), icon: "edit" },
        copyUrlAction(entry.url),
        { id: "delete", label: "Delete", kind: "confirm", confirmLabel: `Delete “${entry.title}”`, confirmHint: "Delete", removesItem: true, danger: true, icon: "trash" },
      ];
    },

    /**
     * Applies a form or ⌘K action through Chrome's bookmarks API: adds a
     * bookmark, saves an edited one (moving it when its folder changed),
     * or deletes one, and returns the confirmation to show. Remembers the
     * folder a bookmark was added or moved to, and drops the cache so the
     * next search shows the change.
     */
    async runAction(item, actionId, value) {
      if (actionId === "add") return addBookmarkFromForm(value);
      if (actionId === "edit") return saveBookmarkFromForm(bookmarkIdOf(item), value);
      if (actionId === "delete") {
        await chrome.bookmarks.remove(bookmarkIdOf(item));
        invalidate();
        return `Deleted “${item.title}”`;
      }
      throw unknownAction(actionId);
    },
  };
}

export const bookmarksProvider = createBookmarksProvider({ id: DEFAULT_PROVIDER_ID, label: "Bookmarks" });
