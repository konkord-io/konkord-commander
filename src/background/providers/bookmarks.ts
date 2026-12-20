import { rankByFields, splitTerms, TITLE_WEIGHT, URL_WEIGHT } from "../../shared/fuzzy";
import type { ActionDef, OpenContext, OpenMode, Provider, ResultItem, SearchResult } from "../../shared/types";
import { faviconUrl } from "../../shared/favicon";
import { canBeFavorite, loadFavorites, urlFavoriteKey, urlOfFavoriteKey, type Favorite } from "../../shared/favorites";
import { editBookmarkForm, folderChoices, formFolderId, newBookmarkForm, parseFormValue, refuseNeverOpenedUrl, rememberFolder } from "../bookmark-form";
import { openedFromIncognito } from "../incognito";
import { getTab, openBookmarkUrl, openBookmarkUrls, openHistoryUrl, openUrl } from "../open";
import { isWebUrl } from "../../shared/link-rules";
import { FOLDER_ACTION, dangerQuestion, folderActions } from "../../shared/container-actions";
import { pickedBookmarkActions, runPickedBookmarkAction } from "./bookmark-picks";
import { loadRecent, recordOpen, type RecentOpen } from "./recent";
import { copyUrlAction, markClose, resultItem, unknownAction } from "./rows";
import {
  buildIndex,
  folderPath,
  folderSummary,
  inScope,
  listFolder,
  matchFolders,
  placeDetail,
  searchPool,
  toDisplayUrl,
  type BookmarkEntry,
  type BookmarkIndex,
  type FolderNode,
} from "./bookmark-tree";

interface BookmarksProviderOptions {
  id: string;
  label: string;
  prefix?: string;
  folderIds?: string[];
}

const DEFAULT_PROVIDER_ID = "bookmarks";
const PATH_WEIGHT = 0.45;
import { ACTIONS_GROUP } from "../../shared/group-counts";
const FOLDERS_GROUP = "Folders";
const BOOKMARKS_GROUP = "Bookmarks";
const ADD_CURRENT_ID = "action:add-current";
const NEW_ID = "action:new";
const EDIT_PREFIX = "action:edit:";
const GO_TO_FOLDER_ID = "goToFolder";
const FAVORITE_PAGE_PREFIX = "fav:";
const FORM_ENTER_LABEL = "Open form";

let cache: Promise<BookmarkIndex> | null = null;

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
 * Returns the indexed bookmark tree, loading it from Chrome on first use
 * and reusing it until a bookmark event invalidates it.
 */
function getIndex(): Promise<BookmarkIndex> {
  cache ??= chrome.bookmarks.getTree().then(buildIndex);
  return cache;
}

/**
 * Returns every bookmark as a searchable entry, from the cached index.
 */
async function getEntries(): Promise<BookmarkEntry[]> {
  return (await getIndex()).entries;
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

interface Place {
  index: BookmarkIndex;
  roots: string[];
  path: FolderNode[];
}

/**
 * Tells which folder ⌥→ and "Go to folder" take a bookmark row to: the
 * folder holding the bookmark, when that is inside the search's scope and
 * somewhere else than the place being shown.
 */
function folderTarget(place: Place, entry: BookmarkEntry): string | undefined {
  const target = folderPath(place.index, place.roots, entry.parentId);
  if (!target) return undefined;
  return (target.at(-1)?.id ?? "") === (place.path.at(-1)?.id ?? "") ? undefined : entry.parentId;
}

/**
 * Converts a bookmark plus its match positions into a palette row owned by
 * the given provider: where it lies as seen from the place on the right
 * (left out for the rows of a folder's own listing, which sit right in
 * it, and which are marked as listed), under the given group header when
 * there is one, and with the folder ⌥→ goes to.
 */
function toItem(
  providerId: string,
  place: Place,
  entry: BookmarkEntry,
  options: { positions?: number[][]; group?: string; listed?: boolean } = {},
): ResultItem {
  const detail = options.listed ? undefined : placeDetail(place.index, place.roots, place.path, entry.folderIds);
  const item = resultItem(
    {
      id: entry.id,
      providerId,
      title: entry.title,
      subtitle: entry.url,
      detail: detail?.text || undefined,
      iconUrl: faviconUrl(entry.url),
      favoriteKey: canBeFavorite(entry.url) ? urlFavoriteKey(entry.url) : undefined,
    },
    options.positions,
  );
  if (options.group) item.group = options.group;
  if (detail?.trim) item.detailTrim = detail.trim;
  if (options.listed) item.listed = true;
  const target = folderTarget(place, entry);
  if (target) item.folderId = target;
  return item;
}

/**
 * Builds the row for a folder: its name, what it holds, and where it lies
 * when it is a search match. ↵ or → on it enters it. The folders Chrome
 * keeps itself (Bookmarks bar, Other bookmarks, Mobile bookmarks) cannot
 * be picked, since they cannot be moved or deleted.
 */
function folderRow(providerId: string, place: Place, folder: FolderNode, group: string, positions?: number[][]): ResultItem {
  const detail = positions ? placeDetail(place.index, place.roots, place.path, folder.ancestors) : undefined;
  const item = resultItem(
    { id: folder.id, providerId, title: folder.title || "Untitled folder", subtitle: folderSummary(folder), detail: detail?.text || undefined, group, folder: true },
    positions ? [positions[0] ?? [], [], positions[1] ?? []] : [],
  );
  if (detail?.trim) item.detailTrim = detail.trim;
  if (isFixedFolder(place.index, folder.id)) item.noPick = true;
  return item;
}

/**
 * Tells whether a folder is one Chrome keeps itself: the untitled root or
 * a folder right in it (Bookmarks bar, Other bookmarks, Mobile bookmarks),
 * which cannot be renamed, moved or deleted.
 */
function isFixedFolder(index: BookmarkIndex, id: string): boolean {
  return index.top.includes(id) || id === index.rootId;
}

/**
 * Names the group a place's own listing is shown under: the folder you are
 * in, the bookmarks bar at the top of all bookmarks, a one-folder
 * command's folder, or "Folders" for a command with several.
 */
function listingHeading(place: Place): string {
  const here = place.path.at(-1);
  if (here) return here.title;
  const live = place.roots.filter((id) => place.index.folders.has(id));
  const top = place.roots.length === 0 ? place.index.barId : live.length === 1 ? live[0] : undefined;
  return (top && place.index.folders.get(top)?.title) || FOLDERS_GROUP;
}

/**
 * Builds the Recents group: bookmarks opened through Konkord Commander,
 * newest first, up to the limit. Only bookmarks opened from here count;
 * the group is never filled up with other bookmarks. Skips bookmarks that
 * no longer exist or lie outside the given entries, and duplicates.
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
  return out;
}

export type FavoritePage = { entry: BookmarkEntry } | { url: string; title: string };

/**
 * Lists the favorite pages a bookmark search shows, in the favorites'
 * order, one per page even when it is bookmarked twice: a favorite that is
 * bookmarked in scope as that bookmark, and, when allPages is set (the
 * bookmark search without a command), every other starred page as the
 * page itself, so a starred tab or history page shows too after it is
 * closed. Repos and other kinds of favorites are left out.
 */
export function favoritePages(favorites: Favorite[], entries: BookmarkEntry[], allPages: boolean): FavoritePage[] {
  const byUrl = new Map<string, BookmarkEntry>();
  for (const e of entries) if (!byUrl.has(e.url)) byUrl.set(e.url, e);
  const out: FavoritePage[] = [];
  for (const f of favorites) {
    const url = urlOfFavoriteKey(f.key);
    if (!url) continue;
    const entry = byUrl.get(url);
    if (entry) out.push({ entry });
    else if (allPages && canBeFavorite(url)) out.push({ url, title: f.title });
  }
  return out;
}

/**
 * Builds the row for a starred page that is not bookmarked, in the
 * bookmark search: its title, its URL and its icon. ↵ opens the page; ⌘K
 * offers to bookmark it and to copy its URL. It cannot be picked with
 * the bookmarks, since it is no bookmark to move or delete.
 */
function favoritePageRow(providerId: string, page: { url: string; title: string }, positions?: number[][]): ResultItem {
  const item = resultItem(
    {
      id: `${FAVORITE_PAGE_PREFIX}${page.url}`,
      providerId,
      title: page.title || toDisplayUrl(page.url),
      subtitle: page.url,
      iconUrl: faviconUrl(page.url),
      favoriteKey: urlFavoriteKey(page.url),
    },
    positions,
  );
  item.noPick = true;
  return item;
}

/**
 * Gives the URL a starred-page row stands for, or undefined for a
 * bookmark row.
 */
function favoritePageUrl(item: ResultItem): string | undefined {
  return item.id.startsWith(FAVORITE_PAGE_PREFIX) ? item.id.slice(FAVORITE_PAGE_PREFIX.length) : undefined;
}

/**
 * Opens a starred page that has no row of its own, checking its URL again
 * since favorites can come from an imported settings file: a bookmarked
 * URL opens as a bookmark, a web page (http or https) opens like any web
 * link, and any other page, such as a chrome:// page starred from
 * history, opens only while Chrome's history still holds it.
 */
async function openFavoritePage(url: string, mode: OpenMode, ctx: OpenContext): Promise<void> {
  const bookmarked = (await getEntries()).find((e) => e.url === url);
  if (bookmarked) await openBookmarkUrl(bookmarked.url, mode, ctx);
  else if (isWebUrl(url)) await openUrl(url, mode, ctx);
  else await openHistoryUrl(url, mode, ctx);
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
 * bookmark". ↵ on these opens the bookmark form instead of a page, which
 * the footer says.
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
        lineIcon: existing ? "edit" : "bookmarkAdd",
        group: ACTIONS_GROUP,
        actionId: existing ? "edit" : "add",
        enterLabel: FORM_ENTER_LABEL,
      }),
    );
  }
  rows.push(
    resultItem({
      id: NEW_ID,
      providerId,
      title: "Create new bookmark",
      subtitle: "Choose a name, URL and folder",
      lineIcon: "bookmarkAdd",
      group: ACTIONS_GROUP,
      actionId: "add",
      enterLabel: FORM_ENTER_LABEL,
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
 * Adds a bookmark from the bookmark form's value, in a new folder first
 * created when the form asks for one, remembers its folder for the next
 * one, drops the cache so searches show it, and says where it went.
 */
async function addBookmarkFromForm(value: string | undefined): Promise<string> {
  const form = parseFormValue(value);
  const url = normalizeUrl(form.url);
  refuseNeverOpenedUrl(form.url, url);
  const folderId = await formFolderId(form);
  await chrome.bookmarks.create({ parentId: folderId, title: form.name || toDisplayUrl(url), url });
  await rememberFolder(folderId);
  invalidate();
  return `Bookmarked in ${await folderName(folderId)}`;
}

/**
 * Saves an edited bookmark from the bookmark form's value, moving it when
 * its folder changed (into a new folder first created when the form asks
 * for one), drops the cache so searches show the change, and says what was
 * saved.
 */
async function saveBookmarkFromForm(id: string, value: string | undefined): Promise<string> {
  const form = parseFormValue(value);
  const url = normalizeUrl(form.url);
  refuseNeverOpenedUrl(form.url, url);
  await chrome.bookmarks.update(id, { title: form.name || toDisplayUrl(url), url });
  const folderId = await formFolderId(form);
  const [node] = await chrome.bookmarks.get(id);
  const moved = node.parentId !== folderId;
  if (moved) {
    await chrome.bookmarks.move(id, { parentId: folderId });
    await rememberFolder(folderId);
  }
  invalidate();
  return moved ? `Bookmark saved and moved to ${await folderName(folderId)}` : "Bookmark saved";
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
 * Finds the bookmark folder a folder row stands for, in the cached index,
 * or undefined for any other row (bookmarks, and lists such as Favorites).
 */
async function folderOf(item: ResultItem): Promise<FolderNode | undefined> {
  if (!item.folder || item.list) return undefined;
  return (await getIndex()).folders.get(item.id);
}

/**
 * Lists the ⌘K actions of a bookmark folder (see folderActions): the
 * folders Chrome keeps itself at the top cannot be renamed or deleted.
 */
async function folderMenu(folder: FolderNode): Promise<ActionDef[]> {
  const index = await getIndex();
  const fixed = isFixedFolder(index, folder.id);
  const form = await newBookmarkForm("New bookmark", undefined, folder.id);
  return folderActions({ title: folder.title, bookmarks: folder.bookmarkCount, fixed }, form);
}

/**
 * Runs an action from a bookmark folder's ⌘K menu: opens every bookmark
 * in it and its subfolders (in the folder's order) in new tabs or a new
 * window, renames it, or deletes it with everything in it. Returns the
 * confirmation to show, if any. New bookmark here is saved like any new
 * bookmark, by the provider's "add".
 */
async function runFolderAction(folder: FolderNode, actionId: string, value: string | undefined, ctx: OpenContext): Promise<string | void> {
  if (actionId === FOLDER_ACTION.openAll || actionId === FOLDER_ACTION.openAllWindow) {
    const urls = (await getEntries()).filter((e) => e.folderIds.includes(folder.id)).map((e) => e.url);
    return openBookmarkUrls(urls, actionId === FOLDER_ACTION.openAll ? "newTab" : "newWindow", ctx);
  }
  if (actionId === FOLDER_ACTION.rename) {
    const title = (value ?? "").trim();
    if (!title) throw new Error("Write a name for the folder.");
    await chrome.bookmarks.update(folder.id, { title });
    invalidate();
    return `Renamed the folder to “${title}”`;
  }
  if (actionId === FOLDER_ACTION.remove) {
    await chrome.bookmarks.removeTree(folder.id);
    invalidate();
    return `Deleted “${folder.title}”`;
  }
  throw unknownAction(actionId);
}

/**
 * Gives the bookmark id a row stands for: its own id, or the bookmark
 * behind an "Edit bookmark for this page" row.
 */
function bookmarkIdOf(item: ResultItem): string {
  return item.id.startsWith(EDIT_PREFIX) ? item.id.slice(EDIT_PREFIX.length) : item.id;
}

/**
 * Creates a bookmarks provider. Without folders it browses and searches
 * every bookmark (the default, prefix-less search); with folders, as
 * configured for a custom command such as /w, it starts inside them and
 * never leaves them. All bookmark providers share one cached bookmark
 * index.
 */
export function createBookmarksProvider(options: BookmarksProviderOptions): Provider {
  const scope = options.folderIds ?? [];

  /**
   * Finds the place a search runs in: the folder the palette asks for,
   * when it lies inside this provider's scope, or else the top level.
   */
  const placeOf = async (folderId?: string): Promise<Place> => {
    const index = await getIndex();
    return { index, roots: scope, path: folderPath(index, scope, folderId) ?? [] };
  };

  /**
   * Lists what a place shows before anything is typed: its folders, then
   * its bookmarks (then, at the top of all bookmarks, Other bookmarks), as
   * many as the limit allows. The top level first has the Actions group
   * (add or edit the current page, create a bookmark); the Favorites and
   * Recents groups are added above the listing for every source alike.
   */
  const browse = async (place: Place, limit: number, tabId: number | undefined): Promise<SearchResult> => {
    const here = place.path.at(-1);
    const heading = listingHeading(place);
    const listing = listFolder(place.index, place.roots, place.path);
    const rows = [
      ...listing.folders.map((f) => folderRow(options.id, place, f, heading)),
      ...listing.bookmarks.map((e) => toItem(options.id, place, e, { group: heading, listed: true })),
      ...listing.after.map((f) => folderRow(options.id, place, f, heading)),
    ];
    const more = rows.length > limit ? { more: true } : {};
    if (here) return { items: rows.slice(0, limit), ...more, ...(rows.length ? {} : { message: `${here.title} is empty` }) };
    const actions = await actionRows(options.id, tabId);
    return { items: [...actions, ...rows.slice(0, limit)], ...more };
  };

  /**
   * Finds the starred pages that are not bookmarked whose title or URL
   * matches what was typed, best first, for the top of the bookmark
   * search without a command.
   */
  const matchingFavoritePages = async (place: Place, terms: string[], limit: number): Promise<ResultItem[]> => {
    const pages = favoritePages(await loadFavorites(), place.index.entries, true).filter((p): p is { url: string; title: string } => !("entry" in p));
    return rankByFields(pages, terms, (p) => [
      { text: p.title || toDisplayUrl(p.url), weight: TITLE_WEIGHT },
      { text: p.url, weight: URL_WEIGHT },
    ], { limit }).map((r) => markClose(favoritePageRow(options.id, r.item, r.positions), r.close));
  };

  /**
   * Searches a place and everything below it. Folders whose name matches
   * come first under Folders; bookmarks follow, fuzzy-matched on title,
   * URL and where they lie as seen from the place (every word must match
   * one of them; title hits weigh most), under Bookmarks when there are
   * folder rows above them. At the top of the bookmark search without a
   * command, starred pages that are not bookmarked match too. Up to limit
   * folders and limit bookmarks are
   * returned, with more set when either was cut, so the palette loads the
   * rest as you scroll.
   */
  const find = async (place: Place, terms: string[], limit: number): Promise<SearchResult> => {
    const pool = searchPool(place.index, place.roots, place.path);
    const details = new Map(pool.bookmarks.map((e) => [e.id, placeDetail(place.index, place.roots, place.path, e.folderIds).text]));
    const ranked = rankByFields(
      pool.bookmarks,
      terms,
      (e) => [
        { text: e.title, weight: TITLE_WEIGHT },
        { text: e.url, weight: URL_WEIGHT },
        { text: details.get(e.id) ?? "", weight: PATH_WEIGHT },
      ],
      { limit: limit + 1, tieBreak: (a, b) => b.dateAdded - a.dateAdded },
    );
    const allFolders = matchFolders(pool.folders, terms, (f) => placeDetail(place.index, place.roots, place.path, f.ancestors).text, PATH_WEIGHT);
    const more = ranked.length > limit || allFolders.length > limit;
    const folders = allFolders.slice(0, limit);
    const group = folders.length ? BOOKMARKS_GROUP : undefined;
    const pages = scope.length === 0 && place.path.length === 0 ? await matchingFavoritePages(place, terms, limit) : [];
    const items = [
      ...folders.map((r) => markClose(folderRow(options.id, place, r.item, FOLDERS_GROUP, r.positions), r.close)),
      ...pages.map((r) => ({ ...r, ...(group ? { group } : {}) })),
      ...ranked.slice(0, limit).map((r) => markClose(toItem(options.id, place, r.item, { positions: r.positions, group }), r.close)),
    ];
    const here = place.path.at(-1);
    if (items.length === 0 && here) return { items, message: `No bookmarks match in ${here.title}` };
    return more ? { items, more } : { items };
  };

  return {
    id: options.id,
    label: options.label,
    prefix: options.prefix,
    placeholder: scope.length ? `Search ${options.label}` : "Search bookmarks",
    resultsGroup: BOOKMARKS_GROUP,
    pickNoun: "bookmark",
    pickMixedNoun: "item",
    picksToActions: true,

    /**
     * Searches or browses at a place: the top level, or the folder the
     * palette entered (folderId), which then comes back as the chips to
     * show in the search field and a "Search in …" placeholder. Nothing
     * typed lists the place (see browse); typing searches it and
     * everything below it (see find).
     */
    async search(query, limit, ctx, folderId) {
      const place = await placeOf(folderId);
      const here = place.path.at(-1);
      const terms = splitTerms(query);
      const found = terms.length === 0 ? await browse(place, limit, ctx.tabId) : await find(place, terms, limit);
      return {
        ...found,
        folder: place.path.map((f) => ({ id: f.id, title: f.title })),
        ...(here ? { placeholder: `Search in ${here.title}` } : {}),
      };
    },

    /**
     * Lists the favorites for the Favorites group and All favorites, in
     * the favorites' order (see favoritePages): without a command every
     * starred page, bookmarked or not; in a folder command only its
     * bookmarks of starred pages.
     */
    async favorites(favs, limit) {
      const place = await placeOf();
      const entries = place.index.entries.filter((e) => inScope(e, scope));
      return favoritePages(favs, entries, scope.length === 0)
        .slice(0, limit)
        .map((p) => ("entry" in p ? toItem(options.id, place, p.entry) : favoritePageRow(options.id, p)));
    },

    /**
     * Lists the bookmarks of this search opened through Konkord Commander,
     * newest first, for the Recents group and All recents. Only bookmarks
     * opened from here count (see pickRecent).
     */
    async recents(limit) {
      const place = await placeOf();
      const entries = place.index.entries.filter((e) => inScope(e, scope));
      return pickRecent(entries, await loadRecent(), limit).map((e) => toItem(options.id, place, e));
    },

    /**
     * Opens a bookmark by looking its URL up by id in the cache instead of
     * trusting a URL sent from the page, records it as recently opened, then
     * hands off to the bookmark opener. A starred page that is not
     * bookmarked opens only when it still is a favorite, and then by the
     * rules of openFavoritePage.
     */
    async open(item, mode, ctx) {
      const page = favoritePageUrl(item);
      if (page !== undefined) {
        const starred = (await loadFavorites()).some((f) => f.key === urlFavoriteKey(page));
        if (starred && canBeFavorite(page)) await openFavoritePage(page, mode, ctx);
        return;
      }
      const entry = (await getEntries()).find((e) => e.id === item.id);
      if (!entry) return;
      if (!(await openedFromIncognito(ctx))) await recordOpen(entry.id);
      await openBookmarkUrl(entry.url, mode, ctx);
    },

    /**
     * Lists what can be done from the ⌘K menu, or by ↵ on an action row:
     * the add form for "Add current site" (prefilled with the page) and
     * "Create new bookmark", the edit form for "Edit bookmark for this
     * page", and for a bookmark Go to folder (when it lies somewhere else
     * than the place shown, which the palette then enters), Edit, Copy URL
     * and Delete, and for a starred page that is not bookmarked Copy URL
     * and Bookmark page. New bookmarks start in this command's folder, if
     * it has one. A folder row gets the folder's actions (see folderMenu).
     */
    async actions(item, ctx) {
      const folder = await folderOf(item);
      if (folder) return folderMenu(folder);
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
      const page = favoritePageUrl(item);
      if (page !== undefined) return [copyUrlAction(page), await bookmarkPageAction("Bookmark page", item.title, page)];
      const entry = (await getEntries()).find((e) => e.id === item.id);
      if (!entry) return [];
      const goTo: ActionDef[] = item.folderId ? [{ id: GO_TO_FOLDER_ID, label: "Go to folder", kind: "folder", folderId: item.folderId, icon: "folder" }] : [];
      return [
        ...goTo,
        { id: "edit", label: "Edit bookmark", kind: "form", form: await editBookmarkForm(entry.id), icon: "edit" },
        copyUrlAction(entry.url),
        { id: "delete", label: "Delete", kind: "run", busyLabel: "Deleting…", removesItem: true, danger: true, icon: "trash", ask: dangerQuestion("Delete bookmark") },
      ];
    },

    /**
     * Applies a form or ⌘K action through Chrome's bookmarks API: adds a
     * bookmark, saves an edited one (moving it when its folder changed),
     * or deletes one (or bookmarks a starred page that is not bookmarked
     * yet), and returns the confirmation to show. Remembers the
     * folder a bookmark was added or moved to, and drops the cache so the
     * next search shows the change. On a folder row it runs the folder
     * action (see runFolderAction); its New bookmark here is an "add".
     */
    async runAction(item, actionId, value, _mode, ctx) {
      const folder = actionId === FOLDER_ACTION.add ? undefined : await folderOf(item);
      if (folder) return runFolderAction(folder, actionId, value, ctx);
      const page = favoritePageUrl(item);
      if (page !== undefined) {
        const done = await runBookmarkPageAction(actionId, value, page);
        if (done) return done;
        throw unknownAction(actionId);
      }
      if (actionId === "add") return addBookmarkFromForm(value);
      if (actionId === "edit") return saveBookmarkFromForm(bookmarkIdOf(item), value);
      if (actionId === "delete") {
        await chrome.bookmarks.remove(bookmarkIdOf(item));
        invalidate();
        return `Deleted “${item.title}”`;
      }
      throw unknownAction(actionId);
    },

    /**
     * Lists the ⌘K actions for several picked bookmarks and folders (see
     * pickedBookmarkActions), with every folder a move can go to, as the
     * bookmark form lists them.
     */
    async bulkActions(items) {
      return pickedBookmarkActions(await getIndex(), items, folderChoices(await chrome.bookmarks.getTree()));
    },

    /**
     * Runs a ⌘K action on several picked bookmarks and folders (see
     * runPickedBookmarkAction), then drops the cache so the list shows
     * the change.
     */
    async runBulkAction(items, actionId, value, ctx) {
      try {
        return await runPickedBookmarkAction(await getIndex(), items, actionId, value, ctx);
      } finally {
        invalidate();
      }
    },
  };
}

export const bookmarksProvider = createBookmarksProvider({ id: DEFAULT_PROVIDER_ID, label: "Bookmarks" });
