const KEY_PREFIX = "fav:";

export interface Favorite {
  key: string;
  title: string;
  at: number;
}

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
 * Gives the URL a url: favorite key stands for, or undefined for any other
 * kind of key.
 */
export function urlOfFavoriteKey(key: string): string | undefined {
  return key.startsWith("url:") ? key.slice(4) : undefined;
}

/**
 * Turns stored or imported favorites into a clean list, oldest first,
 * dropping anything that is not a favorite with a key, and duplicates.
 */
export function normalizeFavorites(raw: unknown): Favorite[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const list: Favorite[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const { key, title, at } = entry as Record<string, unknown>;
    if (typeof key !== "string" || !key || seen.has(key)) continue;
    seen.add(key);
    list.push({ key, title: typeof title === "string" ? title : "", at: typeof at === "number" ? at : 0 });
  }
  return list.sort((a, b) => a.at - b.at);
}

/**
 * Reads every favorite, oldest first. Each favorite is its own key in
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
 * Marks or unmarks one favorite, remembering the title it had when marked.
 */
export async function setFavorite(key: string, title: string, on: boolean): Promise<void> {
  if (on) await chrome.storage.sync.set({ [KEY_PREFIX + key]: { title, at: Date.now() } });
  else await chrome.storage.sync.remove(KEY_PREFIX + key);
}

/**
 * Marks or unmarks several favorites in one write to storage, such as the
 * pages picked in /history.
 */
export async function setFavorites(entries: { key: string; title: string }[], on: boolean): Promise<void> {
  if (entries.length === 0) return;
  if (on) await chrome.storage.sync.set(Object.fromEntries(entries.map((e, i) => [KEY_PREFIX + e.key, { title: e.title, at: Date.now() + i }])));
  else await chrome.storage.sync.remove(entries.map((e) => KEY_PREFIX + e.key));
}

/**
 * Replaces all favorites with the given ones, such as from an imported
 * settings file.
 */
export async function replaceFavorites(favorites: Favorite[]): Promise<void> {
  const old = (await loadFavorites()).map((f) => KEY_PREFIX + f.key);
  if (old.length) await chrome.storage.sync.remove(old);
  const list = normalizeFavorites(favorites);
  if (list.length) await chrome.storage.sync.set(Object.fromEntries(list.map((f) => [KEY_PREFIX + f.key, { title: f.title, at: f.at }])));
}

/**
 * Tells whether a page can be a favorite: not a blank, New Tab, extension
 * or script page, which would only clutter the Favorites group.
 */
export function canBeFavorite(url: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(url) && !/^(about:|chrome:\/\/newtab|chrome-search:|chrome-extension:|javascript:|data:)/i.test(url);
}
