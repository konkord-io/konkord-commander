import { IS_MAC } from "../shared/platform";
import { KEY_VIEW_TITLES, KEYS_PROVIDER_ID, type KeyView } from "../shared/shortcut-list";
import type { ResultItem } from "../shared/types";
import { chordMatches, keyMatches } from "./key-match";
import type { ViewKind } from "./palette-hints";

export type SheetIntent = { kind: "sheet-scroll"; by: "row" | "page"; direction: 1 | -1 } | { kind: "sheet-ignore" };

export interface Sheet {
  readonly canReturn: boolean;
  open(view: KeyView, query: string, onSheet: boolean): void;
  order(items: ResultItem[]): ResultItem[];
  leave(): string;
}

/**
 * Moves the rows of one group to the front of a list, keeping the order
 * within the groups, so /keys starts with the shortcuts for where you came
 * from.
 */
export function withGroupFirst(items: ResultItem[], group: string): ResultItem[] {
  return [...items.filter((i) => i.group === group), ...items.filter((i) => i.group !== group)];
}

/**
 * Names the group of shortcuts that belongs to what the palette shows
 * now, so /keys opened with ⇧⌘/ lists it first: the view's own group, or
 * for results the stacks group in /history and /tabs.
 */
export function keysView(kind: ViewKind, providerId: string): KeyView {
  if (kind === "commands") return "commands";
  if (kind === "actions" || kind === "prompt" || kind === "confirm") return "actions";
  if (kind === "form" || kind === "pick") return "forms";
  return providerId === "builtin:history" || providerId === "builtin:tabs" ? "stacks" : "results";
}

/**
 * Tells whether the results come from /keys, the shortcut sheet.
 */
export function isKeysProvider(providerId: string): boolean {
  return providerId === KEYS_PROVIDER_ID;
}

/**
 * Maps a key on the shortcut sheet, which is read, not chosen from: ↑↓
 * (and ⌃N/⌃P) scroll a few rows, PgUp/PgDn a screen, and ↵ and the
 * actions chord (actionsChord, such as "Mod+K") are taken and do nothing.
 * Returns null for any other key.
 */
export function sheetIntent(e: KeyboardEvent, actionsChord: string, mac = IS_MAC): SheetIntent | null {
  const plain = !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey;
  const ctrlOnly = e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
  const down = (plain && e.key === "ArrowDown") || (ctrlOnly && keyMatches(e, { char: "n", code: "KeyN" }));
  const up = (plain && e.key === "ArrowUp") || (ctrlOnly && keyMatches(e, { char: "p", code: "KeyP" }));
  if (down || up) return { kind: "sheet-scroll", by: "row", direction: down ? 1 : -1 };
  if (plain && (e.key === "PageDown" || e.key === "PageUp")) return { kind: "sheet-scroll", by: "page", direction: e.key === "PageDown" ? 1 : -1 };
  if (e.key === "Enter" || chordMatches(e, actionsChord, mac)) return { kind: "sheet-ignore" };
  return null;
}

/**
 * Keeps what the /keys sheet needs between searches: which group of
 * shortcuts to list first, and the query to go back to with esc. open
 * records both when the sheet is shown (the query only when coming from
 * elsewhere, not when already on the sheet); order puts that group first;
 * canReturn tells whether esc goes back rather than closing; leave forgets
 * both and returns the query to restore.
 */
export function createSheet(): Sheet {
  let first: string | null = null;
  let back: string | null = null;
  return {
    /**
     * Tells whether esc on the sheet goes back to an earlier query.
     */
    get canReturn() {
      return back !== null;
    },

    /**
     * Records the group to list first and, unless the sheet already shows,
     * the query to return to.
     */
    open(view, query, onSheet) {
      first = KEY_VIEW_TITLES[view];
      if (!onSheet) back = query;
    },

    /**
     * Puts the recorded group of shortcuts first, when there is one.
     */
    order(items) {
      return first ? withGroupFirst(items, first) : items;
    },

    /**
     * Forgets the group and the query to return to, and returns that
     * query ("" when there was none).
     */
    leave() {
      const query = back ?? "";
      back = null;
      first = null;
      return query;
    },
  };
}
