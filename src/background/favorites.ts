import { quantity } from "../shared/text";
import { loadFavorites, setFavorite, setFavorites, type Favorite } from "../shared/favorites";
import type { ActionDef, OpenContext, Provider, ResultItem, SearchResult } from "../shared/types";

export const FAVORITES_GROUP = "Favorites";
export const FAVORITE_ACTION_ID = "favorite";

/**
 * Puts favorites first in a provider's results and marks them with a star.
 * With nothing typed, the favorites the provider can show (favRows) come
 * under a Favorites header after any Actions rows, and are left out of the
 * groups below, except a folder's own listing, which always shows all it
 * holds. While typing, matching favorites move above the other matches
 * (but below matching folders), under a Favorites header when the results
 * have headers.
 */
export function arrangeFavorites(items: ResultItem[], favRows: ResultItem[], keys: Set<string>, emptyQuery: boolean): ResultItem[] {
  const marked = items.map((i) => (i.favoriteKey && keys.has(i.favoriteKey) ? { ...i, favorite: true } : i));
  if (emptyQuery) {
    if (favRows.length === 0) return marked;
    const favIds = new Set(favRows.map((r) => r.id));
    const actions = marked.filter((i) => i.actionId);
    const rest = marked.filter((i) => !i.actionId && (i.listed || !favIds.has(i.id)));
    const favs = favRows.map((r) => ({ ...r, favorite: true, group: FAVORITES_GROUP }));
    return [...actions, ...favs, ...rest];
  }
  const favs = marked.filter((i) => i.favorite);
  if (favs.length === 0) return marked;
  const grouped = marked.some((i) => i.group);
  const folders = marked.filter((i) => i.folder);
  return [...folders, ...favs.map((i) => (grouped ? { ...i, group: FAVORITES_GROUP } : i)), ...marked.filter((i) => !i.favorite && !i.folder)];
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
 * Runs a search (inside the bookmark folder given, if any) and arranges
 * its results around the favorites (see arrangeFavorites), passing on the
 * provider's message for an empty list, whether it has more results to
 * load (also when the Favorites group was cut at the limit), and the
 * folder it searched with its placeholder. Inside a folder, nothing typed
 * lists just that folder, so the Favorites group is left out.
 */
export async function searchWithFavorites(provider: Provider, query: string, limit: number, ctx: OpenContext, folderId?: string): Promise<SearchResult> {
  const emptyQuery = query.trim() === "";
  const [found, favorites] = await Promise.all([provider.search(query, limit, ctx, folderId), loadFavorites()]);
  const result: SearchResult = Array.isArray(found) ? { items: found } : found;
  if (favorites.length === 0) return result;
  const keys = new Set(favorites.map((f) => f.key));
  const atTop = !result.folder?.length;
  const allFavRows = emptyQuery && atTop && provider.favorites ? inMarkedOrder(await provider.favorites(favorites, limit + 1, ctx), favorites) : [];
  const favRows = allFavRows.slice(0, limit);
  const more = result.more || allFavRows.length > limit;
  return { ...result, ...(more ? { more } : {}), items: arrangeFavorites(result.items, favRows, keys, emptyQuery) };
}

/**
 * Marks the rows that have no ⌘K actions, so the palette leaves the
 * actions hint out of the footer for them: every row of a source without
 * actions (such as /settings and /about), except rows that can be a
 * favorite, which always have Add to favorites.
 */
export function markNoActions(provider: Provider, items: ResultItem[]): ResultItem[] {
  if (provider.actions) return items;
  return items.map((i) => (i.favoriteKey ? i : { ...i, noActions: true }));
}

/**
 * Builds the ⌘K action that marks or unmarks a result as a favorite.
 */
export function favoriteAction(on: boolean): ActionDef {
  return { id: FAVORITE_ACTION_ID, label: on ? "Remove from favorites" : "Add to favorites", kind: "run", shortcut: "Shift+S", icon: on ? "starOff" : "star" };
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

const BULK_ADD_ID = "bulk:favorite";
const BULK_REMOVE_ID = "bulk:unfavorite";

/**
 * Lists the ⌘K actions for several picked results: the provider's own bulk
 * actions first (such as Remove from history, which asks to confirm), then
 * Add to favorites for those that are not favorites yet and Remove from
 * favorites for those that are.
 */
export async function bulkActionsFor(provider: Provider | undefined, items: ResultItem[], ctx: OpenContext): Promise<ActionDef[]> {
  const keys = new Set((await loadFavorites()).map((f) => f.key));
  const can = items.filter((i) => i.favoriteKey);
  const on = can.filter((i) => keys.has(i.favoriteKey ?? "")).length;
  const actions: ActionDef[] = [];
  if (can.length > on) actions.push({ id: BULK_ADD_ID, label: `Add ${quantity(can.length - on, "page")} to favorites`, kind: "run", busyLabel: "Adding…", icon: "star" });
  if (on > 0) actions.push({ id: BULK_REMOVE_ID, label: `Remove ${quantity(on, "page")} from favorites`, kind: "run", busyLabel: "Removing…", icon: "starOff" });
  return [...((await provider?.bulkActions?.(items, ctx)) ?? []), ...actions];
}

/**
 * Runs a ⌘K action on several picked results: marks or unmarks them as
 * favorites in one go, or hands the action to the provider. Returns the
 * confirmation to show.
 */
export async function runBulkActionFor(provider: Provider | undefined, items: ResultItem[], actionId: string, ctx: OpenContext): Promise<string> {
  if (actionId === BULK_ADD_ID || actionId === BULK_REMOVE_ID) {
    const on = actionId === BULK_ADD_ID;
    const keys = new Set((await loadFavorites()).map((f) => f.key));
    const change = items
      .filter((i) => i.favoriteKey && keys.has(i.favoriteKey) !== on)
      .map((i) => ({ key: i.favoriteKey as string, title: i.title }));
    await setFavorites(change, on);
    return on ? `Added ${quantity(change.length, "page")} to favorites` : `Removed ${quantity(change.length, "page")} from favorites`;
  }
  if (!provider?.runBulkAction) throw new Error("These results have no such action");
  return (await provider.runBulkAction(items, actionId, ctx)) || "Done";
}
