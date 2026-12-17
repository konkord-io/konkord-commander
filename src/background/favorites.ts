import { loadFavorites, setFavorite, type Favorite } from "../shared/favorites";
import type { ActionDef, OpenContext, Provider, ResultItem, SearchResult } from "../shared/types";

export const FAVORITES_GROUP = "Favorites";
export const FAVORITE_ACTION_ID = "favorite";

/**
 * Puts favorites first in a provider's results and marks them with a star.
 * With nothing typed, the favorites the provider can show (favRows) come
 * under a Favorites header after any Actions rows, and are left out of the
 * groups below. While typing, matching favorites move above the other
 * matches, under a Favorites header when the results have headers.
 */
export function arrangeFavorites(items: ResultItem[], favRows: ResultItem[], keys: Set<string>, emptyQuery: boolean): ResultItem[] {
  const marked = items.map((i) => (i.favoriteKey && keys.has(i.favoriteKey) ? { ...i, favorite: true } : i));
  if (emptyQuery) {
    if (favRows.length === 0) return marked;
    const favIds = new Set(favRows.map((r) => r.id));
    const actions = marked.filter((i) => i.actionId);
    const rest = marked.filter((i) => !i.actionId && !favIds.has(i.id));
    const favs = favRows.map((r) => ({ ...r, favorite: true, group: FAVORITES_GROUP }));
    return [...actions, ...favs, ...rest];
  }
  const favs = marked.filter((i) => i.favorite);
  if (favs.length === 0) return marked;
  const grouped = marked.some((i) => i.group);
  return [...favs.map((i) => (grouped ? { ...i, group: FAVORITES_GROUP } : i)), ...marked.filter((i) => !i.favorite)];
}

/**
 * Orders a provider's favorite rows the way the favorites were marked,
 * oldest first, so the Favorites group stays put as you add to it.
 */
function inMarkedOrder(rows: ResultItem[], favorites: Favorite[]): ResultItem[] {
  const order = new Map(favorites.map((f, i) => [f.key, i]));
  const rank = (r: ResultItem): number => order.get(r.favoriteKey ?? "") ?? favorites.length;
  return [...rows].sort((a, b) => rank(a) - rank(b));
}

/**
 * Runs a search and arranges its results around the favorites (see
 * arrangeFavorites), passing on the provider's message for an empty list.
 */
export async function searchWithFavorites(provider: Provider, query: string, limit: number, ctx: OpenContext): Promise<SearchResult> {
  const emptyQuery = query.trim() === "";
  const [found, favorites] = await Promise.all([provider.search(query, limit, ctx), loadFavorites()]);
  const { items, message } = Array.isArray(found) ? { items: found, message: undefined } : found;
  if (favorites.length === 0) return { items, message };
  const keys = new Set(favorites.map((f) => f.key));
  const favRows = emptyQuery && provider.favorites ? inMarkedOrder(await provider.favorites(favorites, limit, ctx), favorites).slice(0, limit) : [];
  return { items: arrangeFavorites(items, favRows, keys, emptyQuery), message };
}

/**
 * Builds the ⌘K action that marks or unmarks a result as a favorite.
 */
export function favoriteAction(on: boolean): ActionDef {
  return { id: FAVORITE_ACTION_ID, label: on ? "Remove from favorites" : "Add to favorites", kind: "run", shortcut: "Shift+S" };
}

/**
 * Lists a result's ⌘K actions with Add to or Remove from favorites first,
 * for results that can be favorites.
 */
export async function actionsWithFavorite(provider: Provider | undefined, item: ResultItem, ctx: OpenContext): Promise<ActionDef[]> {
  const actions = (await provider?.actions?.(item, ctx)) ?? [];
  if (!item.favoriteKey) return actions;
  const on = (await loadFavorites()).some((f) => f.key === item.favoriteKey);
  return [favoriteAction(on), ...actions];
}

/**
 * Marks a result as a favorite, or unmarks it when it already is one, and
 * returns the confirmation to show.
 */
export async function toggleFavorite(item: ResultItem): Promise<string> {
  if (!item.favoriteKey) throw new Error("This result cannot be a favorite");
  const on = (await loadFavorites()).some((f) => f.key === item.favoriteKey);
  await setFavorite(item.favoriteKey, item.title, !on);
  return on ? "Removed from favorites" : "Added to favorites";
}
