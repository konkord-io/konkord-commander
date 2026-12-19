import type { ActionDef, ResultItem, StackInfo } from "../../shared/types";
import { faviconUrl } from "../../shared/favicon";
import { canBeFavorite, urlFavoriteKey } from "../../shared/favorites";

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
