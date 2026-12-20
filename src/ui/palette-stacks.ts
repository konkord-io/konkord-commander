import { quantity } from "../shared/text";
import { el } from "../shared/dom";
import type { ResultItem } from "../shared/types";
import { ALT_LABEL } from "./palette-hints";

export interface StackState {
  isOpen(item: ResultItem): boolean;
  expand(folded: ResultItem[]): ResultItem[];
  toggle(row: ResultItem, open?: boolean): boolean;
  setAll(folded: ResultItem[], open: boolean): void;
}

/**
 * Keeps which history stacks are open in the palette's results. A stack
 * that starts open (a small one, with "Stack when more than 3 pages") is
 * remembered when it is folded, any other stack when it is opened, so a
 * fresh search keeps what you opened and folded. Pure state, no DOM:
 * isOpen tells a stack row's state, expand lists the rows to draw with the
 * pages of open stacks under their row, toggle opens or folds one stack
 * row (returning whether anything changed) and setAll opens or folds every
 * stack among the given rows.
 */
export function createStackState(): StackState {
  const expanded = new Set<string>();
  const folded = new Set<string>();

  /**
   * Tells whether a stack row is open: a stack that starts open until you
   * fold it, any other stack once you open it. Rows that are no stack are
   * never open.
   */
  function isOpen(item: ResultItem): boolean {
    if (!item.stack) return false;
    return item.stack.startOpen ? !folded.has(item.id) : expanded.has(item.id);
  }

  /**
   * Records a stack row as open or folded, in the set that holds the
   * exceptions to how the stack starts.
   */
  function set(row: ResultItem, open: boolean): void {
    const startOpen = !!row.stack?.startOpen;
    const changed = startOpen ? folded : expanded;
    if (open === !startOpen) changed.add(row.id);
    else changed.delete(row.id);
  }

  return {
    isOpen,

    /**
     * Lists the results to show: the folded results from the provider,
     * with the pages of every open stack right under its row, in the
     * stack's group and marked as belonging to it.
     */
    expand(rows) {
      return rows.flatMap((item) =>
        item.stack && isOpen(item)
          ? [item, ...item.stack.items.map((page) => ({ ...page, group: item.group, inStack: item.id }))]
          : [item],
      );
    },

    /**
     * Opens or folds one stack row; pass open to force a direction.
     * Returns false when the row is no stack or already is that way.
     */
    toggle(row, open) {
      if (!row.stack) return false;
      const next = open ?? !isOpen(row);
      if (next === isOpen(row)) return false;
      set(row, next);
      return true;
    },

    /**
     * Opens or folds every stack among the rows at once (⌥→ and ⌥←).
     */
    setAll(rows, open) {
      for (const row of rows) if (row.stack) set(row, open);
    },
  };
}

/**
 * Starts the card an open stack and its pages are drawn in: a list item
 * holding a group list labelled with the stack's name, with the stack's
 * own row first. Returns the card to add to the results and the inner
 * list the stack's pages go into.
 */
export function stackBox(stack: ResultItem, row: HTMLElement): { card: HTMLLIElement; rows: HTMLUListElement } {
  const card = el("li", "bp-stack-box");
  card.setAttribute("role", "presentation");
  const rows = el("ul", "bp-stack-list");
  rows.setAttribute("role", "group");
  rows.setAttribute("aria-label", stack.title);
  rows.append(row);
  card.append(rows);
  return { card, rows };
}

/**
 * Builds the line that closes an open stack's card: how many of its pages
 * (or the stack's own noun, such as tabs) are shown, and the keys that
 * fold it.
 */
export function stackEnd(stack: ResultItem): HTMLElement {
  const end = el("li", "bp-stack-end");
  end.setAttribute("role", "presentation");
  const shown = stack.stack?.items.length ?? 0;
  const count = stack.stack?.count ?? shown;
  const keys = el("span", "bp-stack-end-keys");
  keys.append(el("kbd", "bp-shortcut", "←"), " fold · ", el("kbd", "bp-shortcut", `${ALT_LABEL}←`), " fold all");
  end.append(el("span", "", shown < count ? `Showing ${shown} of ${count}` : quantity(count, stack.stack?.noun ?? "page")), keys);
  return end;
}
