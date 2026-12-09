import type { ActionDef, ResultItem } from "../../shared/types";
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
  return { id: "copyUrl", label: "Copy URL", kind: "copy", text: url };
}

/**
 * The shared "bookmark this" action; the label says what is being
 * bookmarked ("Bookmark tab", "Bookmark page").
 */
export function bookmarkAction(label: string): ActionDef {
  return { id: "bookmark", label, kind: "run", busyLabel: "Bookmarking…" };
}

/**
 * Bookmarks a page under Other bookmarks, naming it after its URL when it
 * has no title. The shared code behind the bookmark action.
 */
export async function bookmarkUrl(title: string | undefined, url: string | undefined): Promise<void> {
  await chrome.bookmarks.create({ title: title || url, url });
}

/**
 * Builds the error a provider throws for an action id it does not know.
 */
export function unknownAction(actionId: string): Error {
  return new Error(`Unknown action ${actionId}`);
}
