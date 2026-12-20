import type { ActionDef, ResultItem, StackInfo } from "../../shared/types";
import { faviconUrl } from "../../shared/favicon";
import { canBeFavorite, urlFavoriteKey } from "../../shared/favorites";
import { CLOSE_LIMIT, CLOSE_WHEN_FEWER } from "../../shared/fuzzy";

export const CLOSE_GROUP = "Close matches";

type RowBase = Omit<ResultItem, "titleMatches" | "subtitleMatches" | "detailMatches">;

/**
 * Completes a row with its match positions for title, subtitle and detail,
 * in that order, filling every list the ranking did not provide with an
 * empty one, so providers never spell out empty arrays.
 */
export function resultItem(base: RowBase, positions: number[][] = []): ResultItem {
  return {
    ...base,
    titleMatches: positions[0] ?? [],
    subtitleMatches: positions[1] ?? [],
    detailMatches: positions[2] ?? [],
  };
}

/**
 * Marks a row found as a close match rather than as typed, so the search
 * shows it under Close matches (see arrangeCloseMatches).
 */
export function markClose<R extends ResultItem>(row: R, close: boolean | undefined): R {
  return close ? { ...row, close: true } : row;
}

/**
 * Puts the close matches of a search below everything found as typed,
 * under Close matches, at most 5 of them, so neither a better score nor
 * being a favorite lifts one above an exact match. Drops them when 3 or
 * more rows were found as typed, which can happen when a source ranks
 * several lists separately.
 */
export function arrangeCloseMatches(items: ResultItem[]): ResultItem[] {
  if (!items.some((i) => i.close)) return items;
  const exact = items.filter((i) => !i.close);
  if (exact.length >= CLOSE_WHEN_FEWER) return exact;
  const close = items.filter((i) => i.close).slice(0, CLOSE_LIMIT);
  return [...exact, ...close.map((i) => ({ ...i, group: CLOSE_GROUP, groupTotal: undefined }))];
}

/**
 * Builds a row for a page identified by its URL (an open tab or a history
 * entry): the title falls back to the URL, the URL is the subtitle, and the
 * favicon is only asked for when there is a URL. The URL also names the
 * page as a favorite.
 */
export function urlRow(
  base: { id: string; providerId: string; title: string; url: string; detail: string; group?: string },
  positions?: number[][],
): ResultItem {
  const { url, title, ...rest } = base;
  return resultItem(
    { ...rest, title: title || url, subtitle: url, iconUrl: url ? faviconUrl(url) : undefined, favoriteKey: canBeFavorite(url) ? urlFavoriteKey(url) : undefined },
    positions,
  );
}

/**
 * The shared "Copy URL" action for rows that have one URL to copy.
 */
export function copyUrlAction(url: string): ActionDef {
  return { id: "copyUrl", label: "Copy URL", kind: "copy", text: url, icon: "copy" };
}

/**
 * Builds the error a provider throws for an action id it does not know.
 */
export function unknownAction(actionId: string): Error {
  return new Error(`Unknown action ${actionId}`);
}

/**
 * Turns the row of a stack's top entry into the stack's header: it keeps
 * the top entry's icon and opening, takes the stack's id, title and
 * subtitle, and drops the highlights, the detail and the favorite star,
 * which belonged to the single entry.
 */
export function stackHeader(top: ResultItem, header: { id: string; title: string; subtitle: string; stack: StackInfo }): ResultItem {
  return {
    ...top,
    ...header,
    titleMatches: [],
    subtitleMatches: [],
    detail: undefined,
    detailMatches: [],
    favoriteKey: undefined,
  };
}
