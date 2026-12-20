import { quantity } from "../shared/text";
import type { ResultItem } from "../shared/types";

export interface Picks {
  readonly size: number;
  has(item: ResultItem): boolean;
  toggle(item: ResultItem, on?: boolean): void;
  span(rows: ResultItem[]): void;
  endSpan(): void;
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
 * (a stack all its pages); span picks the rows of a ⇧ range, replacing the
 * previous span, and endSpan keeps it as it is; clear forgets them; bulk
 * wraps them into one result for the ⌘K menu; pages lists them.
 */
export function createPicks(): Picks {
  const picked = new Map<string, ResultItem>();
  let spanned = new Set<string>();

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
     * Makes the given rows the current ⇧ range, from its anchor to the
     * selected row (⇧↑↓, ⇧click): pages the previous span picked that are
     * not among the rows are unpicked, so moving back toward the anchor
     * shrinks the range, and pages picked another way (such as ⌘click)
     * stay picked.
     */
    span(rows) {
      const pages = rows.flatMap(pagesOf);
      const keep = new Set(pages.map((p) => p.id));
      for (const id of spanned) if (!keep.has(id)) picked.delete(id);
      const next = new Set<string>();
      for (const page of pages) {
        if (spanned.has(page.id) || !picked.has(page.id)) next.add(page.id);
        picked.set(page.id, page);
      }
      spanned = next;
    },

    /**
     * Keeps the current span's rows picked as they are, so the next span
     * (from a new anchor) adds to them instead of replacing them.
     */
    endSpan() {
      spanned = new Set();
    },

    /**
     * Forgets the picked pages and the current span.
     */
    clear() {
      picked.clear();
      spanned = new Set();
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
