import { isNeverOpened } from "./link-rules";

const KEY_PREFIX = "fav:";

export interface Favorite {
  key: string;
  title: string;
  at: number;
  order: number;
  subtitle?: string;
  url?: string;
}

export interface FavoriteInfo {
  subtitle?: string;
  url?: string;
}

const MAX_SAVED_URL = 2000;

/**
 * Names a page as a favorite by its URL, so the same page is starred as a
 * bookmark, an open tab and a history entry, on every computer (bookmark
 * ids differ between computers, URLs do not).
 */
export function urlFavoriteKey(url: string): string {
  return `url:${url}`;
}

/**
 * Names a GitHub repo as a favorite by its owner/name, in lower case since
 * GitHub names are case-insensitive.
 */
export function repoFavoriteKey(fullName: string): string {
  return `repo:${fullName.toLowerCase()}`;
}

/**
 * Names a custom source's result as a favorite by the command's id and the
 * result's own id, so it is starred only in that command and stays a
 * favorite when its URL or title changes at the source.
 */
export function sourceFavoriteKey(commandId: string, itemId: string): string {
  return `${sourceFavoritePrefix(commandId)}${itemId}`;
}

/**
 * Gives the start every favorite key of one custom source command shares.
 */
export function sourceFavoritePrefix(commandId: string): string {
  return `src:${commandId}:`;
}

/**
 * Gives the result id a custom source command's favorite key stands for,
 * or undefined when the key belongs to anything else.
 */
export function sourceItemOfFavoriteKey(key: string, commandId: string): string | undefined {
  const prefix = sourceFavoritePrefix(commandId);
  return key.startsWith(prefix) && key.length > prefix.length ? key.slice(prefix.length) : undefined;
}

/**
 * Gives the URL a url: favorite key stands for, or undefined for any other
 * kind of key.
 */
export function urlOfFavoriteKey(key: string): string | undefined {
  return key.startsWith("url:") ? key.slice(4) : undefined;
}

/**
 * Turns stored or imported favorites into a clean list in your own order,
 * dropping anything that is not a favorite with a key, and duplicates. A
 * favorite saved before favorites had an order (or from an older settings
 * file) takes the time it was marked as its place, so the old oldest-first
 * list is the starting order and nothing is lost.
 */
export function normalizeFavorites(raw: unknown): Favorite[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const list: Favorite[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const { key, title, at, order, subtitle, url } = entry as Record<string, unknown>;
    if (typeof key !== "string" || !key || seen.has(key)) continue;
    seen.add(key);
    const time = typeof at === "number" && Number.isFinite(at) ? at : 0;
    const favorite: Favorite = { key, title: typeof title === "string" ? title : "", at: time, order: typeof order === "number" && Number.isFinite(order) ? order : time };
    list.push({ ...favorite, ...savedInfo({ subtitle, url }) });
  }
  return list.sort((a, b) => a.order - b.order || a.at - b.at);
}

/**
 * Gives the place a newly marked favorite takes: after every favorite
 * there is, so new favorites go at the end of your order, even when
 * another computer's clock is ahead.
 */
export function nextOrder(favorites: Favorite[], now: number): number {
  return Math.max(now, ...favorites.map((f) => f.order + 1));
}

/**
 * Works out the stored changes that move one favorite to where another
 * is, and that one to where the first was, such as ⌥↑ in All favorites.
 * The two swap places; when they share a place (favorites marked in the
 * same millisecond long ago), every favorite is numbered anew in the
 * order shown, with the two swapped. Returns the favorites to write, or
 * nothing when either key is not a favorite.
 */
export function swapFavorites(favorites: Favorite[], key: string, otherKey: string): Favorite[] {
  const a = favorites.find((f) => f.key === key);
  const b = favorites.find((f) => f.key === otherKey);
  if (!a || !b || a === b) return [];
  if (a.order !== b.order) return [{ ...a, order: b.order }, { ...b, order: a.order }];
  const list = favorites.map((f) => (f === a ? b : f === b ? a : f));
  return list.map((f, i) => ({ ...f, order: i }));
}

/**
 * Keeps the extra text a favorite is saved with so it can show without its
 * source, such as a custom source's result: a subtitle and a URL, when they
 * are text, and the URL only when it is short enough to sync and is no
 * javascript: or data: URL.
 */
export function savedInfo(info: { subtitle?: unknown; url?: unknown } | undefined): FavoriteInfo {
  const out: FavoriteInfo = {};
  if (typeof info?.subtitle === "string" && info.subtitle) out.subtitle = info.subtitle.slice(0, 300);
  if (typeof info?.url === "string" && info.url && info.url.length <= MAX_SAVED_URL && !isNeverOpened(info.url)) out.url = info.url;
  return out;
}

/**
 * Builds what is stored for one favorite under its own sync key, with its
 * subtitle and URL only when it has them.
 */
function stored(f: Pick<Favorite, "title" | "at" | "order" | "subtitle" | "url">): { title: string; at: number; order: number } & FavoriteInfo {
  return { title: f.title, at: f.at, order: f.order, ...savedInfo(f) };
}

/**
 * Reads every favorite, in your own order. Each favorite is its own key in
 * chrome.storage.sync, so they follow the Chrome profile like the commands
 * do without running into the size limit of a single sync key.
 */
export async function loadFavorites(): Promise<Favorite[]> {
  const all = await chrome.storage.sync.get(null);
  const entries = Object.entries(all)
    .filter(([k]) => k.startsWith(KEY_PREFIX))
    .map(([k, v]) => ({ ...(v as object), key: k.slice(KEY_PREFIX.length) }));
  return normalizeFavorites(entries);
}

/**
 * Marks or unmarks one favorite, remembering the title it had when marked
 * and, when given, the subtitle and URL to show it with when its source
 * no longer lists it. A new favorite goes at the end of your order.
 */
export async function setFavorite(key: string, title: string, on: boolean, info?: FavoriteInfo): Promise<void> {
  await setFavorites([{ key, title, ...info }], on);
}

/**
 * Marks or unmarks several favorites in one write to storage, such as the
 * pages picked in /history. New favorites go at the end of your order, in
 * the order given.
 */
export async function setFavorites(entries: ({ key: string; title: string } & FavoriteInfo)[], on: boolean): Promise<void> {
  if (entries.length === 0) return;
  if (!on) {
    await chrome.storage.sync.remove(entries.map((e) => KEY_PREFIX + e.key));
    return;
  }
  const now = Date.now();
  const start = nextOrder(await loadFavorites(), now);
  await chrome.storage.sync.set(Object.fromEntries(entries.map((e, i) => [KEY_PREFIX + e.key, stored({ ...e, at: now + i, order: start + i })])));
}

/**
 * Swaps the places of two favorites in your order (see swapFavorites).
 */
export async function swapFavoriteOrder(key: string, otherKey: string): Promise<void> {
  const change = swapFavorites(await loadFavorites(), key, otherKey);
  if (change.length) await chrome.storage.sync.set(Object.fromEntries(change.map((f) => [KEY_PREFIX + f.key, stored(f)])));
}

/**
 * Removes every favorite of one custom source command, such as when the
 * command is deleted, so its results do not stay behind in sync storage.
 */
export async function removeSourceFavorites(commandId: string): Promise<void> {
  const prefix = sourceFavoritePrefix(commandId);
  const keys = (await loadFavorites()).filter((f) => f.key.startsWith(prefix)).map((f) => KEY_PREFIX + f.key);
  if (keys.length) await chrome.storage.sync.remove(keys);
}

/**
 * Replaces all favorites with the given ones, such as from an imported
 * settings file.
 */
export async function replaceFavorites(favorites: Favorite[]): Promise<void> {
  const old = (await loadFavorites()).map((f) => KEY_PREFIX + f.key);
  if (old.length) await chrome.storage.sync.remove(old);
  const list = normalizeFavorites(favorites);
  if (list.length) await chrome.storage.sync.set(Object.fromEntries(list.map((f) => [KEY_PREFIX + f.key, stored(f)])));
}

/**
 * Tells whether a page can be a favorite: not a blank, New Tab, extension
 * or script page, which would only clutter the Favorites group, and never
 * a javascript: or data: URL, in any spelling (see isNeverOpened). Which
 * favorites may then open is decided when one is opened, by where its URL
 * is found: bookmarks, history or the web.
 */
export function canBeFavorite(url: string): boolean {
  if (isNeverOpened(url)) return false;
  return /^[a-z][a-z0-9+.-]*:/i.test(url) && !/^(about:|chrome:\/\/newtab|chrome-search:|chrome-extension:|javascript:|data:)/i.test(url);
}

/**
 * Tells whether a favorite from a settings file may be imported: a page
 * favorite only when its URL can be a favorite (see canBeFavorite), so a
 * file cannot plant javascript: or data: favorites. Other kinds of
 * favorites, such as repos and custom source results, are kept.
 */
export function canImportFavorite(favorite: Favorite): boolean {
  const url = urlOfFavoriteKey(favorite.key);
  return url === undefined || canBeFavorite(url);
}
