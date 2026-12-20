import type { ResultItem } from "../../shared/types";

export const FAVORITE_PAGE_PREFIX = "favpage:";

/**
 * Reads the tab id of a /tabs row: a tab's own row, or the row of a
 * favorite page open in several tabs ("favpage:" and the id of its last
 * used tab), which stands for that tab.
 */
export function tabIdOf(item: Pick<ResultItem, "id">): number {
  return Number(item.id.startsWith(FAVORITE_PAGE_PREFIX) ? item.id.slice(FAVORITE_PAGE_PREFIX.length) : item.id);
}
