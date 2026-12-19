import { quantity } from "../shared/text";
import { loadFavorites, setFavorite, setFavorites, swapFavoriteOrder, type Favorite } from "../shared/favorites";
import { shownLimit } from "../shared/settings";
import type { ActionDef, OpenContext, Provider, ResultItem, SearchResponse, SearchResult } from "../shared/types";
import { liveSettings } from "./live-settings";
import {
  arrangeBeforeTyping,
  arrangeWhileTyping,
  FOLDERS_GROUP,
  LIST_KINDS,
  LIST_TITLES,
  listContents,
  listOfFolder,
  listRow,
  markFavorites,
  matchListName,
  type ListKind,
} from "./lists";

export const FAVORITE_ACTION_ID = "favorite";
export const MOVE_FAVORITE_ACTION_ID = "moveFavorite";

/**
 * Orders a provider's favorite rows in your own order of the favorites,
 * so the Favorites group and All favorites list them the way you arranged
 * them.
 */
function inMarkedOrder(rows: ResultItem[], favorites: Favorite[]): ResultItem[] {
  const order = new Map(favorites.map((f, i) => [f.key, i]));
  const rank = (r: ResultItem): number => order.get(r.favoriteKey ?? "") ?? favorites.length;
  return [...rows].sort((a, b) => rank(a) - rank(b));
}

/**
 * Collects every row of one of a provider's lists, in order: its
 * favorites in your order, or its recents newest first. Undefined when
 * the provider has no such list.
 */
async function listRows(provider: Provider, kind: ListKind, favorites: Favorite[], ctx: OpenContext): Promise<ResultItem[] | undefined> {
  if (kind === "favorites") {
    if (!provider.favorites) return undefined;
    return favorites.length ? inMarkedOrder(await provider.favorites(favorites, Number.MAX_SAFE_INTEGER, ctx), favorites) : [];
  }
  return provider.recents ? provider.recents(Number.MAX_SAFE_INTEGER, ctx) : undefined;
}

/**
 * Builds the Favorites and Recents rows for what was typed at a source's
 * top level, for each list the source has whose name matches, saying how
 * many rows it holds.
 */
async function matchingLists(provider: Provider, query: string, favorites: Favorite[], ctx: OpenContext): Promise<ResultItem[]> {
  const rows: ResultItem[] = [];
  for (const kind of LIST_KINDS) {
    const positions = matchListName(LIST_TITLES[kind], query);
    if (!positions) continue;
    const all = await listRows(provider, kind, favorites, ctx);
    if (all) rows.push(listRow(provider.id, kind, LIST_TITLES[kind], quantity(all.length, provider.listNoun ?? "page"), FOLDERS_GROUP, positions));
  }
  return rows;
}

/**
 * Runs a search (inside the folder or list given, if any) and arranges its
 * results around the favorites and recents, the same way for every
 * source. Inside the Favorites or Recents list it shows that list (see
 * listContents). Before you type at the top level, it adds the Favorites
 * and Recents groups as many rows long as Settings → Palette says, with
 * their All rows or, when set to Off, their rows in the Lists group (see
 * arrangeBeforeTyping). While typing at the top level, the Favorites and
 * Recents rows show when their name matches, and matching favorites come
 * first (see arrangeWhileTyping). Inside a folder, nothing typed lists
 * just that folder. Passes on the provider's message for an empty list,
 * whether it has more results to load, and the folder it searched with
 * its placeholder.
 */
export async function searchWithFavorites(provider: Provider, query: string, limit: number, ctx: OpenContext, folderId?: string): Promise<SearchResult> {
  const emptyQuery = query.trim() === "";
  const list = listOfFolder(folderId);
  if (list) {
    const favorites = await loadFavorites();
    const rows = await listRows(provider, list, favorites, ctx);
    if (rows) return listContents(list, rows, query, limit, new Set(favorites.map((f) => f.key)));
  }
  const [found, favorites] = await Promise.all([provider.search(query, limit, ctx, list ? undefined : folderId), loadFavorites()]);
  const result: SearchResult = Array.isArray(found) ? { items: found } : found;
  const keys = new Set(favorites.map((f) => f.key));
  const atTop = !result.folder?.length;
  if (!atTop) return { ...result, items: emptyQuery ? markFavorites(result.items, keys) : arrangeWhileTyping({ items: result.items, keys, inPlace: provider.favoritesInPlace }) };
  if (!emptyQuery) {
    const lists = provider.favoritesInPlace ? [] : await matchingLists(provider, query, favorites, ctx);
    return { ...result, items: arrangeWhileTyping({ items: result.items, keys, lists, inPlace: provider.favoritesInPlace, resultsGroup: provider.resultsGroup }) };
  }
  const settings = liveSettings();
  const [favRows, recentRows] = await Promise.all([listRows(provider, "favorites", favorites, ctx), listRows(provider, "recents", favorites, ctx)]);
  const items = arrangeBeforeTyping({
    providerId: provider.id,
    items: result.items,
    favorites: favRows,
    recents: recentRows,
    keys,
    favoritesShown: shownLimit(settings.favoritesShown),
    recentsShown: shownLimit(settings.recentsShown),
    noun: provider.listNoun,
    resultsGroup: provider.resultsGroup,
  });
  return { ...result, items };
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
 * returns the confirmation to show. A result that names what to save with
 * it (favoriteInfo, such as a custom source's subtitle and URL) keeps that
 * with the favorite.
 */
export async function toggleFavorite(item: ResultItem): Promise<string> {
  if (!item.favoriteKey) throw new Error("This result cannot be a favorite");
  const on = (await loadFavorites()).some((f) => f.key === item.favoriteKey);
  await setFavorite(item.favoriteKey, item.title, !on, item.favoriteInfo);
  return on ? "Removed from favorites" : "Added to favorites";
}

/**
 * Moves a favorite one place in your order, to where the favorite next to
 * it in All favorites is (⌥↑ or ⌥↓), and says nothing, since the list
 * shows the move.
 */
export async function moveFavorite(item: ResultItem, otherKey: string | undefined): Promise<void> {
  if (!item.favoriteKey || !otherKey) throw new Error("Only favorites can be moved");
  await swapFavoriteOrder(item.favoriteKey, otherKey);
}

export const BULK_ADD_ID = "bulk:favorite";
export const BULK_REMOVE_ID = "bulk:unfavorite";

/**
 * Builds Add to favorites and Remove from favorites for several picked
 * results, from the keys of the favorites saved now: Add counts the pages
 * that are not favorites yet and Remove those that are, each page once
 * (two tabs of one page count as one). noun names what is counted, such
 * as "page" in "Add 3 pages to favorites"; null leaves it at the number,
 * as in "Add 3 to favorites". An action with nothing to count is left out.
 */
export function favoriteBulkActions(items: ResultItem[], saved: Set<string>, noun: string | null = "page"): ActionDef[] {
  const keys = new Set(items.map((i) => i.favoriteKey).filter((k): k is string => !!k));
  const on = [...keys].filter((k) => saved.has(k)).length;
  const off = keys.size - on;
  const count = (n: number): string => (noun ? quantity(n, noun) : String(n));
  const actions: ActionDef[] = [];
  if (off > 0) actions.push({ id: BULK_ADD_ID, label: `Add ${count(off)} to favorites`, kind: "run", busyLabel: "Adding…", icon: "star" });
  if (on > 0) actions.push({ id: BULK_REMOVE_ID, label: `Remove ${count(on)} from favorites`, kind: "run", busyLabel: "Removing…", icon: "starOff" });
  return actions;
}

/**
 * Reads the saved favorites and builds the favorites actions for several
 * picked results (see favoriteBulkActions), for a provider that places
 * them in its own bulk menu.
 */
export async function loadFavoriteBulkActions(items: ResultItem[], noun: string | null = "page"): Promise<ActionDef[]> {
  return favoriteBulkActions(items, new Set((await loadFavorites()).map((f) => f.key)), noun);
}

/**
 * Gives what a search response says about picking several results in a
 * source that allows it: that it does, the noun its picks are counted
 * with ("tab", or "bookmark", else the palette says "page"), the noun for
 * when a folder is among them ("item"), and whether ↵ with rows picked
 * shows their actions instead of opening them.
 */
export function pickFields(provider: Provider): Pick<SearchResponse, "multiSelect" | "pickNoun" | "pickMixedNoun" | "picksToActions"> {
  const noun = provider.pickNoun ?? provider.listNoun;
  return {
    multiSelect: true,
    ...(noun ? { pickNoun: noun } : {}),
    ...(provider.pickMixedNoun ? { pickMixedNoun: provider.pickMixedNoun } : {}),
    ...(provider.picksToActions ? { picksToActions: true } : {}),
  };
}

/**
 * Lists the ⌘K actions for several picked results: the provider's own bulk
 * actions first (such as Remove from history, which asks to confirm), then
 * Add to favorites for those that are not favorites yet and Remove from
 * favorites for those that are. A provider whose own list already holds
 * the favorites actions, in the place it wants them (such as /tabs), gets
 * no second copy.
 */
export async function bulkActionsFor(provider: Provider | undefined, items: ResultItem[], ctx: OpenContext): Promise<ActionDef[]> {
  const own = (await provider?.bulkActions?.(items, ctx)) ?? [];
  if (own.some((a) => a.id === BULK_ADD_ID || a.id === BULK_REMOVE_ID)) return own;
  return [...own, ...(await loadFavoriteBulkActions(items))];
}

/**
 * Runs a ⌘K action on several picked results: marks or unmarks them as
 * favorites in one go (with what each result names to save with it), or
 * hands the action to the provider, with the text typed for it when it
 * asked for some (such as a name for a new tab group). Returns the
 * confirmation to show.
 */
export async function runBulkActionFor(provider: Provider | undefined, items: ResultItem[], actionId: string, value: string | undefined, ctx: OpenContext): Promise<string> {
  if (actionId === BULK_ADD_ID || actionId === BULK_REMOVE_ID) {
    const on = actionId === BULK_ADD_ID;
    const keys = new Set((await loadFavorites()).map((f) => f.key));
    const change = items
      .filter((i, n) => i.favoriteKey && keys.has(i.favoriteKey) !== on && items.findIndex((j) => j.favoriteKey === i.favoriteKey) === n)
      .map((i) => ({ key: i.favoriteKey as string, title: i.title, ...i.favoriteInfo }));
    await setFavorites(change, on);
    return on ? `Added ${quantity(change.length, "page")} to favorites` : `Removed ${quantity(change.length, "page")} from favorites`;
  }
  if (!provider?.runBulkAction) throw new Error("These results have no such action");
  return (await provider.runBulkAction(items, actionId, value, ctx)) || "Done";
}
