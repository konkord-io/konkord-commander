import { quantity } from "../shared/text";
import type { ResultItem } from "../shared/types";

export interface Picks {
  readonly size: number;
  has(item: ResultItem): boolean;
  toggle(item: ResultItem, on?: boolean): void;
  range(rows: ResultItem[]): void;
  clear(): void;
  bulk(noun?: string): ResultItem;
  pages(): ResultItem[];
}

/**
 * Lists the pages a row stands for when picked: the row itself, or every
 * page of a stack.
 */
export function pagesOf(item: ResultItem): ResultItem[] {
  return item.stack ? item.stack.items : [item];
}

/**
 * Keeps the pages picked in a source that lets you pick several results
 * (⇧↑↓, ⌘click, ⇧click), in the order they were picked. Pure state, no
 * DOM: the palette decides which rows can be picked and redraws the marks.
 * size counts the picked pages; has tells whether a row is picked (a page
 * that is, or a stack whose pages all are); toggle picks or unpicks a row
 * (a stack all its pages); range picks every given row; clear forgets
 * them; bulk wraps them into one result for the ⌘K menu; pages lists them.
 */
export function createPicks(): Picks {
  const picked = new Map<string, ResultItem>();

  /**
   * Tells whether a row is picked: a page that is, or a stack whose pages
   * all are.
   */
  function has(item: ResultItem): boolean {
    return pagesOf(item).every((p) => picked.has(p.id));
  }

  /**
   * Picks or unpicks a row; without on, flips whether it is picked.
   */
  function toggle(item: ResultItem, on?: boolean): void {
    const next = on ?? !has(item);
    for (const page of pagesOf(item)) {
      if (next) picked.set(page.id, page);
      else picked.delete(page.id);
    }
  }

  return {
    /**
     * Counts the picked pages.
     */
    get size() {
      return picked.size;
    },
    has,
    toggle,

    /**
     * Picks every given row, for ⇧click from the selected row.
     */
    range(rows) {
      for (const row of rows) toggle(row, true);
    },

    /**
     * Forgets the picked pages.
     */
    clear() {
      picked.clear();
    },

    /**
     * Wraps the picked pages into one result for the ⌘K menu, so the
     * actions view, confirmations and messages work for several pages like
     * for one, titled with how many there are of noun ("3 pages", or "3
     * tabs" in /tabs). Only call it with pages picked.
     */
    bulk(noun = "page") {
      const pages = [...picked.values()];
      const title = quantity(pages.length, noun);
      return { id: "bulk", providerId: pages[0].providerId, title, subtitle: "", titleMatches: [], subtitleMatches: [], detailMatches: [], bulk: pages };
    },

    /**
     * Lists the picked pages in the order they were picked.
     */
    pages() {
      return [...picked.values()];
    },
  };
}
