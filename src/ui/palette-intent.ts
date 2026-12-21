import type { CommandInfo } from "../shared/commands";
import type { PaletteKeyId, PaletteKeys } from "../shared/palette-keys";
import { IS_MAC } from "../shared/platform";
import { shortcutFromEvent } from "../shared/shortcut";
import type { ResultItem } from "../shared/types";
import { chordMatches, keyMatches } from "./key-match";
import type { ViewKind } from "./palette-hints";
import { sheetIntent, type SheetIntent } from "./palette-sheet";

export type KeyIntent =
  | { kind: "composing" }
  | { kind: "toggle-menu" }
  | { kind: "menu-rows" }
  | { kind: "jump"; command: CommandInfo }
  | { kind: "favorite" }
  | { kind: "keys" }
  | SheetIntent
  | { kind: "rows" }
  | { kind: "actions" }
  | { kind: "pick-move"; direction: 1 | -1 }
  | { kind: "pick-toggle" }
  | { kind: "move"; direction: 1 | -1 }
  | { kind: "reorder"; direction: 1 | -1 }
  | { kind: "page"; direction: 1 | -1 }
  | { kind: "all-stacks"; open: boolean }
  | { kind: "stack"; open: boolean }
  | { kind: "folder-open" }
  | { kind: "folder-of" }
  | { kind: "folder-up" }
  | { kind: "complete" }
  | { kind: "notice-run" }
  | { kind: "notice-dismiss" }
  | { kind: "enter" }
  | { kind: "back" }
  | { kind: "none" };

export interface KeyContext {
  live: boolean;
  menuOpen: boolean;
  view: ViewKind;
  paletteKeys: PaletteKeys;
  commands: CommandInfo[];
  sheet: boolean;
  multiSelect: boolean;
  item: ResultItem | undefined;
  hasStacks: boolean;
  caretAtEnd: boolean;
  caretAtStart: boolean;
  inFolder?: boolean;
  typed?: boolean;
  reorder?: boolean;
  notice?: boolean;
  mac?: boolean;
}

/**
 * Maps a key press in the palette's search field to what it should do,
 * without doing it, so the palette can switch on the result. The order is
 * the precedence: a key typed while composing (IME) does nothing; the gear
 * menu's key toggles it and the rows key switches rows while it is open
 * (the palette then hands every other key to the open menu first); a
 * command's own shortcut jumps to it in the results and command list;
 * the palette shortcuts from Settings → Keyboard (favorite, keys, rows,
 * actions) apply only in a live palette, with the /keys sheet taking its
 * scroll keys before rows and actions; then ⇧↑↓ picks in a source that
 * lets you pick several, and ⇧→ at the caret's end picks or unpicks the
 * selected row there (as ⌘click does), ⌥↑↓ moves the selected row in your order where
 * rows can be moved (reorder, such as All favorites) with nothing typed,
 * ↑↓ and ⌃N/⌃P move, PgUp/PgDn page, ⌥→ at the
 * caret's end enters the folder of the selected bookmark, ⌥←→ open or
 * fold every stack, ←→ at the caret's edge open or fold the selected
 * stack, → at the caret's end enters the selected bookmark folder, ← at
 * the caret's start or ⌫ at its end go up one folder when nothing is
 * typed inside a folder (inFolder, typed), tab completes a command, ↵ runs
 * and esc goes back. While the welcome or update card shows (notice), ⌥↵
 * runs its first button and ⌥⌫ dismisses it, before the keys above that
 * use ⌥. item is the selected result while the results view
 * shows.
 */
export function keyIntent(e: KeyboardEvent, ctx: KeyContext): KeyIntent {
  const mac = ctx.mac ?? IS_MAC;
  /**
   * Tells whether the key is the palette shortcut with this id.
   */
  const isKey = (id: PaletteKeyId): boolean => chordMatches(e, ctx.paletteKeys[id], mac);
  if (e.isComposing) return { kind: "composing" };
  if (isKey("menu") && ctx.live) return { kind: "toggle-menu" };
  if (ctx.menuOpen && isKey("rows") && ctx.live) return { kind: "menu-rows" };
  const results = ctx.view === "results";
  const ctrlOnly = e.ctrlKey && !e.metaKey && !e.altKey;
  const command = commandForKey(e, ctx);
  if (command) return { kind: "jump", command };
  if (isKey("favorite") && ctx.live) return { kind: "favorite" };
  if (isKey("keys") && ctx.live) return { kind: "keys" };
  const sheet = ctx.sheet ? sheetIntent(e, ctx.paletteKeys.actions, mac) : null;
  if (sheet) return sheet;
  if (isKey("rows") && ctx.live) return { kind: "rows" };
  if (isKey("actions") && ctx.live) return { kind: "actions" };
  const altAlone = e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey;
  if (ctx.notice && results && altAlone && e.key === "Enter") return { kind: "notice-run" };
  if (ctx.notice && results && altAlone && e.key === "Backspace") return { kind: "notice-dismiss" };
  const arrow = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
  if (arrow && e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && ctx.multiSelect && results) return { kind: "pick-move", direction: arrow };
  const shiftOnly = e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey;
  if (e.key === "ArrowRight" && shiftOnly && ctx.multiSelect && results && ctx.caretAtEnd) return { kind: "pick-toggle" };
  if (arrow && e.altKey && !e.shiftKey && !e.metaKey && !e.ctrlKey && results && ctx.reorder && !ctx.typed) return { kind: "reorder", direction: arrow };
  if (e.key === "ArrowDown" || (ctrlOnly && keyMatches(e, { char: "n", code: "KeyN" }))) return { kind: "move", direction: 1 };
  if ((e.key === "PageDown" || e.key === "PageUp") && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) return { kind: "page", direction: e.key === "PageDown" ? 1 : -1 };
  if (e.key === "ArrowUp" || (ctrlOnly && keyMatches(e, { char: "p", code: "KeyP" }))) return { kind: "move", direction: -1 };
  const side = e.key === "ArrowRight" ? "right" : e.key === "ArrowLeft" ? "left" : null;
  const plain = !e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey;
  const altOnly = e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey;
  if (side === "right" && altOnly && results && ctx.item?.folderId && ctx.caretAtEnd) return { kind: "folder-of" };
  if (side && altOnly && results && ctx.hasStacks) return { kind: "all-stacks", open: side === "right" };
  if (side === "right" && results && ctx.item?.stack && ctx.caretAtEnd && !e.shiftKey) return { kind: "stack", open: true };
  if (side === "left" && results && (ctx.item?.stack || ctx.item?.inStack) && ctx.caretAtStart && !e.shiftKey) return { kind: "stack", open: false };
  if (side === "right" && plain && results && ctx.item?.folder && ctx.caretAtEnd) return { kind: "folder-open" };
  const up = (side === "left" && ctx.caretAtStart) || (e.key === "Backspace" && ctx.caretAtEnd);
  if (up && plain && results && ctx.inFolder && !ctx.typed) return { kind: "folder-up" };
  if (e.key === "Tab" && !e.shiftKey && ctx.view === "commands") return { kind: "complete" };
  if (e.key === "Enter") return { kind: "enter" };
  if (e.key === "Escape") return { kind: "back" };
  return { kind: "none" };
}

/**
 * Finds the command whose own shortcut was pressed, in the results or
 * command list (not while a menu or prompt is open).
 */
function commandForKey(e: KeyboardEvent, ctx: KeyContext): CommandInfo | undefined {
  if (ctx.view !== "results" && ctx.view !== "commands") return undefined;
  const pressed = shortcutFromEvent(e);
  return pressed ? ctx.commands.find((c) => c.shortcut === pressed) : undefined;
}
