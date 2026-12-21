import { rankByFields, splitTerms } from "../shared/fuzzy";
import { quantity } from "../shared/text";
import type { ResultItem, SearchResult } from "../shared/types";
import { resultItem } from "./providers/rows";

export type ListKind = "favorites" | "recents";

export const LIST_KINDS: readonly ListKind[] = ["favorites", "recents"];
export const LIST_IDS: Record<ListKind, string> = { favorites: "list:favorites", recents: "list:recents" };
export const LIST_TITLES: Record<ListKind, string> = { favorites: "Favorites", recents: "Recents" };
export const FAVORITES_GROUP = "Favorites";
export const RECENTS_GROUP = "Recents";
export const LISTS_GROUP = "Lists";
export const FOLDERS_GROUP = "Folders";
const DEFAULT_NOUN = "page";

/**
 * Tells which list a folder id stands for, when the palette entered the
 * Favorites or Recents list instead of a folder of the source, or
 * undefined for any other folder id (or none).
 */
export function listOfFolder(folderId: string | undefined): ListKind | undefined {
  return LIST_KINDS.find((kind) => LIST_IDS[kind] === folderId);
}

/**
 * Builds the row that stands for a whole list, entered like a folder with
 * ↵ or →: "Favorites" or "Recents" in the Lists group (when the list is
 * Off before you type) or in the Folders group (when what you type
 * matches its name), or "All favorites" / "All recents" at the end of a
 * capped group. It carries the list's line icon, a star or a clock.
 */
export function listRow(providerId: string, kind: ListKind, title: string, subtitle: string, group: string, titleMatches: number[] = []): ResultItem {
  return resultItem(
    { id: LIST_IDS[kind], providerId, title, subtitle, group, folder: true, list: true, lineIcon: kind === "favorites" ? "star" : "history" },
    [titleMatches],
  );
}

/**
 * Marks the rows (and the rows inside their stacks) that are favorites
 * with the star.
 */
export function markFavorites(items: ResultItem[], keys: Set<string>): ResultItem[] {
  if (keys.size === 0) return items;
  return items.map((i) => {
    const favorite = !!i.favoriteKey && keys.has(i.favoriteKey);
    const stack = i.stack ? { ...i.stack, items: markFavorites(i.stack.items, keys) } : undefined;
    if (!favorite && !stack) return i;
    return { ...i, ...(favorite ? { favorite: true } : {}), ...(stack ? { stack } : {}) };
  });
}

export interface BeforeTyping {
  providerId: string;
  items: ResultItem[];
  favorites?: ResultItem[];
  recents?: ResultItem[];
  keys: Set<string>;
  favoritesShown: number;
  recentsShown: number;
  noun?: string;
  resultsGroup?: string;
}

/**
 * Lays out what a source shows before you type, at its top level, in the
 * one order every source follows: its Actions rows, then the Favorites
 * group, then the Recents group, then a Lists group, then the source's own
 * listing. favorites and recents are every row of each list, in order
 * (left undefined for a source without that list). Each group shows as
 * many rows as its setting allows (favoritesShown, recentsShown) and ends
 * with an "All favorites" / "All recents" row when there are more; a list
 * set to Off is a single row in the Lists group instead. Recents leaves
 * out favorites, which already show above it. Favorites shown in the
 * group are left out of the listing below, except rows of a folder's or a
 * window's own listing (listed), which always shows all it holds. When
 * any of these groups show, listing rows without a header get the
 * source's own header (resultsGroup), so they do not look like part of
 * the group above them.
 */
export function arrangeBeforeTyping(b: BeforeTyping): ResultItem[] {
  const noun = b.noun ?? DEFAULT_NOUN;
  const marked = markFavorites(b.items, b.keys);
  const actions = marked.filter((i) => i.actionId);
  const out: ResultItem[] = [...actions];
  const lists: ResultItem[] = [];
  let shownFavorites = new Set<string>();
  if (b.favorites) {
    const all = b.favorites;
    if (b.favoritesShown === 0) {
      lists.push(listRow(b.providerId, "favorites", LIST_TITLES.favorites, quantity(all.length, noun), LISTS_GROUP));
    } else {
      const shown = all.slice(0, b.favoritesShown);
      shownFavorites = new Set(shown.map((r) => r.id));
      out.push(...shown.map((r) => ({ ...r, favorite: true, group: FAVORITES_GROUP, groupTotal: all.length })));
      if (all.length > shown.length) {
        out.push({ ...listRow(b.providerId, "favorites", "All favorites", `${all.length - shown.length} more · ${all.length} in all`, FAVORITES_GROUP), groupTotal: all.length });
      }
    }
  }
  if (b.recents) {
    const all = markFavorites(b.recents, b.keys);
    const rest = all.filter((r) => !r.favorite);
    if (b.recentsShown === 0) {
      lists.push(listRow(b.providerId, "recents", LIST_TITLES.recents, quantity(all.length, noun), LISTS_GROUP));
    } else if (rest.length) {
      const shown = rest.slice(0, b.recentsShown);
      out.push(...shown.map((r) => ({ ...r, group: RECENTS_GROUP, groupTotal: rest.length })));
      if (rest.length > shown.length) {
        out.push({ ...listRow(b.providerId, "recents", "All recents", `${rest.length - shown.length} more · ${all.length} in all`, RECENTS_GROUP), groupTotal: rest.length });
      }
    }
  }
  out.push(...lists);
  const listing = marked.filter((i) => !i.actionId && (i.listed || !shownFavorites.has(i.id)));
  const fallback = out.length > actions.length ? b.resultsGroup : undefined;
  out.push(...listing.map((i) => (i.group || !fallback ? i : { ...i, group: fallback })));
  return out;
}

/**
 * Finds where a list's name matches what was typed: every typed word must
 * appear in the name, ignoring case. Returns the matched positions in the
 * name, or null when it does not match.
 */
export function matchListName(name: string, query: string): number[] | null {
  const terms = splitTerms(query);
  if (terms.length === 0) return null;
  const lower = name.toLowerCase();
  const hits = new Set<number>();
  for (const term of terms) {
    const at = lower.indexOf(term.toLowerCase());
    if (at < 0) return null;
    for (let i = at; i < at + term.length; i++) hits.add(i);
  }
  return [...hits].sort((a, b) => a - b);
}

export interface WhileTyping {
  items: ResultItem[];
  keys: Set<string>;
  lists?: ResultItem[];
  inPlace?: boolean;
  resultsGroup?: string;
}

/**
 * Lays out the matches while you type: the matching favorites come first,
 * under Favorites when the results have headers, since they are the pages
 * you use most; then the Favorites and Recents rows whose name matches
 * (lists) and the matching folders, under Folders; then everything else. When list rows are shown, results
 * without a header get the source's own header (resultsGroup), so they do
 * not look like folders. A source whose order means something on its own,
 * such as /history, keeps it (inPlace): favorites only get their star.
 */
export function arrangeWhileTyping(t: WhileTyping): ResultItem[] {
  const marked = markFavorites(t.items, t.keys);
  if (t.inPlace) return marked;
  const lists = t.lists ?? [];
  const folders = marked.filter((i) => i.folder);
  const favs = marked.filter((i) => i.favorite && !i.folder);
  const rest = marked.filter((i) => !i.favorite && !i.folder);
  if (favs.length === 0 && lists.length === 0) return marked;
  const grouped = lists.length > 0 || marked.some((i) => i.group);
  const fallback = lists.length > 0 ? t.resultsGroup : undefined;
  return [
    ...favs.map((i) => (grouped ? { ...i, group: FAVORITES_GROUP } : i)),
    ...lists,
    ...folders,
    ...rest.map((i) => (i.group || !fallback ? i : { ...i, group: fallback })),
  ];
}

/**
 * Shows the inside of a list the palette entered, such as All favorites:
 * every row of the list in its order under the list's name, as many as
 * the limit allows (with more set when there are others), or, while
 * typing, the rows whose title, URL or info match, best first. Comes back
 * with the list as the chip in the search field and a "Search in …"
 * placeholder; only Favorites can be reordered, with nothing typed.
 */
export function listContents(kind: ListKind, rows: ResultItem[], query: string, limit: number, keys: Set<string>): SearchResult {
  const title = LIST_TITLES[kind];
  const terms = splitTerms(query);
  const base = { folder: [{ id: LIST_IDS[kind], title }], placeholder: `Search in ${title}` };
  const marked = markFavorites(rows, keys);
  if (terms.length === 0) {
    const items = marked.slice(0, limit).map((r) => ({ ...r, group: title, listed: true }));
    const message = items.length ? undefined : kind === "favorites" ? "No favorites yet" : "No recents yet";
    return { ...base, items, ...(marked.length > limit ? { more: true } : {}), ...(message ? { message } : {}), ...(kind === "favorites" ? { reorderable: true } : {}) };
  }
  const ranked = rankByFields(marked, terms, (r) => [
    { text: r.title, weight: 1 },
    { text: r.subtitle, weight: 0.5 },
    { text: r.detail ?? "", weight: 0.3 },
  ]);
  const items = ranked.slice(0, limit).map(({ item, positions, close }) => ({
    ...item,
    ...(close ? { close } : {}),
    group: title,
    listed: true,
    titleMatches: positions[0] ?? [],
    subtitleMatches: positions[1] ?? [],
    detailMatches: positions[2] ?? [],
  }));
  return { ...base, items, ...(ranked.length > limit ? { more: true } : {}), ...(items.length ? {} : { message: `Nothing in ${title} matches` }) };
}
