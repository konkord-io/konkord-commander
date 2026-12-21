import { describe, expect, it } from "vitest";
import type { CommandInfo } from "../shared/commands";
import { DEFAULT_PALETTE_KEYS } from "../shared/palette-keys";
import type { ResultItem } from "../shared/types";
import { keyIntent, type KeyContext } from "./palette-intent";

/**
 * Builds a stub key press on a Mac keyboard, with no modifiers unless
 * given.
 */
function key(k: string, code = "", extra: Partial<KeyboardEvent> = {}): KeyboardEvent {
  return { key: k, code, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, isComposing: false, ...extra } as KeyboardEvent;
}

/**
 * Builds a stub ⌘ chord for a letter.
 */
function cmd(letter: string, extra: Partial<KeyboardEvent> = {}): KeyboardEvent {
  return key(letter.toLowerCase(), `Key${letter.toUpperCase()}`, { metaKey: true, ...extra });
}

const GHA = { prefix: "gha", label: "GitHub Actions", type: "github", shortcut: "Alt+G" } as CommandInfo;
const FOLDER: ResultItem = { id: "f", providerId: "bookmarks", title: "Work", subtitle: "", titleMatches: [], subtitleMatches: [], detailMatches: [], folder: true };
const IN_FOLDER: ResultItem = { id: "b", providerId: "bookmarks", title: "Grafana", subtitle: "", titleMatches: [], subtitleMatches: [], detailMatches: [], folderId: "f" };
const STACK: ResultItem = { id: "s", providerId: "builtin:history", title: "s", subtitle: "", titleMatches: [], subtitleMatches: [], detailMatches: [], stack: { name: "s", count: 2, items: [] } };

/**
 * Builds a key context for a live palette showing ordinary results, with
 * the given fields changed.
 */
function ctx(change: Partial<KeyContext> = {}): KeyContext {
  return {
    live: true,
    menuOpen: false,
    view: "results",
    paletteKeys: DEFAULT_PALETTE_KEYS,
    commands: [GHA],
    sheet: false,
    multiSelect: false,
    item: undefined,
    hasStacks: false,
    caretAtEnd: true,
    caretAtStart: false,
    mac: true,
    ...change,
  };
}

describe("keyIntent", () => {
  it("ignores keys while composing, before anything else", () => {
    expect(keyIntent(cmd("B", { isComposing: true }), ctx()).kind).toBe("composing");
  });

  it("toggles the gear menu, and switches rows while it is open", () => {
    expect(keyIntent(cmd("B"), ctx()).kind).toBe("toggle-menu");
    expect(keyIntent(cmd("U"), ctx({ menuOpen: true })).kind).toBe("menu-rows");
    expect(keyIntent(cmd("U"), ctx()).kind).toBe("rows");
    expect(keyIntent(cmd("B"), ctx({ live: false })).kind).toBe("none");
  });

  it("maps the palette shortcuts only in a live palette", () => {
    expect(keyIntent(cmd("K"), ctx()).kind).toBe("actions");
    expect(keyIntent(cmd("I"), ctx()).kind).toBe("keys");
    expect(keyIntent(cmd("S", { shiftKey: true, key: "S" }), ctx()).kind).toBe("favorite");
    expect(keyIntent(cmd("K"), ctx({ live: false })).kind).toBe("none");
  });

  it("follows the keys set in Settings → Keyboard", () => {
    const paletteKeys = { ...DEFAULT_PALETTE_KEYS, actions: "Mod+J" };
    expect(keyIntent(cmd("J"), ctx({ paletteKeys })).kind).toBe("actions");
    expect(keyIntent(cmd("K"), ctx({ paletteKeys })).kind).toBe("none");
  });

  it("jumps to a command by its own shortcut in results and the command list only", () => {
    const press = key("©", "KeyG", { altKey: true });
    expect(keyIntent(press, ctx())).toEqual({ kind: "jump", command: GHA });
    expect(keyIntent(press, ctx({ view: "commands" })).kind).toBe("jump");
    expect(keyIntent(press, ctx({ view: "actions" })).kind).toBe("none");
  });

  it("scrolls the /keys sheet and swallows ↵ and the actions key there", () => {
    expect(keyIntent(key("ArrowDown"), ctx({ sheet: true }))).toEqual({ kind: "sheet-scroll", by: "row", direction: 1 });
    expect(keyIntent(key("Enter"), ctx({ sheet: true })).kind).toBe("sheet-ignore");
    expect(keyIntent(cmd("K"), ctx({ sheet: true })).kind).toBe("sheet-ignore");
    expect(keyIntent(cmd("I"), ctx({ sheet: true })).kind).toBe("keys");
    expect(keyIntent(key("Escape"), ctx({ sheet: true })).kind).toBe("back");
  });

  it("moves with ↑↓ and ⌃N/⌃P (⌃ only), and pages with plain PgUp/PgDn", () => {
    expect(keyIntent(key("ArrowDown"), ctx())).toEqual({ kind: "move", direction: 1 });
    expect(keyIntent(key("ArrowUp", "", { metaKey: true }), ctx())).toEqual({ kind: "move", direction: -1 });
    expect(keyIntent(key("n", "KeyN", { ctrlKey: true }), ctx())).toEqual({ kind: "move", direction: 1 });
    expect(keyIntent(key("p", "KeyP", { ctrlKey: true }), ctx())).toEqual({ kind: "move", direction: -1 });
    expect(keyIntent(key("n", "KeyN", { ctrlKey: true, metaKey: true }), ctx()).kind).toBe("none");
    expect(keyIntent(key("PageDown"), ctx())).toEqual({ kind: "page", direction: 1 });
    expect(keyIntent(key("PageUp", "", { shiftKey: true }), ctx()).kind).toBe("none");
  });

  it("picks with ⇧↑↓ only where several results can be picked", () => {
    expect(keyIntent(key("ArrowDown", "", { shiftKey: true }), ctx({ multiSelect: true }))).toEqual({ kind: "pick-move", direction: 1 });
    expect(keyIntent(key("ArrowUp", "", { shiftKey: true }), ctx({ multiSelect: true }))).toEqual({ kind: "pick-move", direction: -1 });
    expect(keyIntent(key("ArrowDown", "", { shiftKey: true }), ctx())).toEqual({ kind: "move", direction: 1 });
    expect(keyIntent(key("ArrowDown", "", { shiftKey: true }), ctx({ multiSelect: true, view: "actions" }))).toEqual({ kind: "move", direction: 1 });
  });

  it("picks or unpicks the selected row with ⇧→ at the caret's end, where several results can be picked", () => {
    expect(keyIntent(key("ArrowRight", "", { shiftKey: true }), ctx({ multiSelect: true }))).toEqual({ kind: "pick-toggle" });
    expect(keyIntent(key("ArrowRight", "", { shiftKey: true }), ctx({ multiSelect: true, caretAtEnd: false })).kind).toBe("none");
    expect(keyIntent(key("ArrowRight", "", { shiftKey: true }), ctx()).kind).toBe("none");
    expect(keyIntent(key("ArrowRight", "", { shiftKey: true }), ctx({ multiSelect: true, view: "actions" })).kind).toBe("none");
    expect(keyIntent(key("ArrowRight", "", { shiftKey: true, metaKey: true }), ctx({ multiSelect: true })).kind).toBe("none");
    expect(keyIntent(key("ArrowLeft", "", { shiftKey: true }), ctx({ multiSelect: true })).kind).toBe("none");
  });

  it("opens and folds stacks with ←→ at the caret's edge and every stack with ⌥←→", () => {
    expect(keyIntent(key("ArrowRight", "", { altKey: true }), ctx({ hasStacks: true }))).toEqual({ kind: "all-stacks", open: true });
    expect(keyIntent(key("ArrowLeft", "", { altKey: true }), ctx({ hasStacks: true }))).toEqual({ kind: "all-stacks", open: false });
    expect(keyIntent(key("ArrowRight", "", { altKey: true }), ctx()).kind).toBe("none");
    expect(keyIntent(key("ArrowRight"), ctx({ item: STACK }))).toEqual({ kind: "stack", open: true });
    expect(keyIntent(key("ArrowRight"), ctx({ item: STACK, caretAtEnd: false })).kind).toBe("none");
    expect(keyIntent(key("ArrowLeft"), ctx({ item: { ...STACK, stack: undefined, inStack: "s" }, caretAtStart: true }))).toEqual({ kind: "stack", open: false });
    expect(keyIntent(key("ArrowLeft"), ctx({ item: STACK })).kind).toBe("none");
  });

  it("enters a bookmark folder with → at the caret's end, and a bookmark's folder with ⌥→", () => {
    expect(keyIntent(key("ArrowRight"), ctx({ item: FOLDER }))).toEqual({ kind: "folder-open" });
    expect(keyIntent(key("ArrowRight"), ctx({ item: FOLDER, caretAtEnd: false })).kind).toBe("none");
    expect(keyIntent(key("ArrowRight", "", { shiftKey: true }), ctx({ item: FOLDER })).kind).toBe("none");
    expect(keyIntent(key("ArrowRight", "", { altKey: true }), ctx({ item: IN_FOLDER }))).toEqual({ kind: "folder-of" });
    expect(keyIntent(key("ArrowRight", "", { altKey: true }), ctx({ item: IN_FOLDER, hasStacks: true }))).toEqual({ kind: "folder-of" });
    expect(keyIntent(key("ArrowRight", "", { altKey: true }), ctx({ item: IN_FOLDER, caretAtEnd: false })).kind).toBe("none");
    expect(keyIntent(key("ArrowRight"), ctx({ item: IN_FOLDER })).kind).toBe("none");
    expect(keyIntent(key("ArrowRight", "", { altKey: true }), ctx({ item: IN_FOLDER, view: "actions" })).kind).toBe("none");
  });

  it("moves the selected row with ⌥↑ and ⌥↓ only where rows can be moved, with nothing typed", () => {
    expect(keyIntent(key("ArrowUp", "", { altKey: true }), ctx({ reorder: true }))).toEqual({ kind: "reorder", direction: -1 });
    expect(keyIntent(key("ArrowDown", "", { altKey: true }), ctx({ reorder: true }))).toEqual({ kind: "reorder", direction: 1 });
    expect(keyIntent(key("ArrowDown", "", { altKey: true }), ctx({ reorder: true, typed: true }))).toEqual({ kind: "move", direction: 1 });
    expect(keyIntent(key("ArrowDown", "", { altKey: true }), ctx())).toEqual({ kind: "move", direction: 1 });
  });

  it("goes up a folder with ⌫ or ← only inside a folder with nothing typed", () => {
    expect(keyIntent(key("Backspace"), ctx({ inFolder: true }))).toEqual({ kind: "folder-up" });
    expect(keyIntent(key("ArrowLeft"), ctx({ inFolder: true, caretAtStart: true }))).toEqual({ kind: "folder-up" });
    expect(keyIntent(key("ArrowLeft"), ctx({ inFolder: true, caretAtStart: false })).kind).toBe("none");
    expect(keyIntent(key("Backspace"), ctx({ inFolder: true, typed: true })).kind).toBe("none");
    expect(keyIntent(key("Backspace"), ctx({ inFolder: true, caretAtEnd: false })).kind).toBe("none");
    expect(keyIntent(key("Backspace", "", { altKey: true }), ctx({ inFolder: true })).kind).toBe("none");
    expect(keyIntent(key("Backspace"), ctx()).kind).toBe("none");
    expect(keyIntent(key("Escape"), ctx({ inFolder: true })).kind).toBe("back");
  });

  it("completes with tab in the command list, runs with ↵ and goes back with esc", () => {
    expect(keyIntent(key("Tab"), ctx({ view: "commands" })).kind).toBe("complete");
    expect(keyIntent(key("Tab"), ctx()).kind).toBe("none");
    expect(keyIntent(key("Enter", "", { metaKey: true }), ctx()).kind).toBe("enter");
    expect(keyIntent(key("Escape"), ctx({ view: "form" })).kind).toBe("back");
    expect(keyIntent(key("a", "KeyA"), ctx()).kind).toBe("none");
  });

  it("runs or dismisses the notice card with ⌥↵ and ⌥⌫ only while it shows", () => {
    const altEnter = key("Enter", "Enter", { altKey: true });
    const altBack = key("Backspace", "Backspace", { altKey: true });
    expect(keyIntent(altEnter, ctx({ notice: true })).kind).toBe("notice-run");
    expect(keyIntent(altBack, ctx({ notice: true })).kind).toBe("notice-dismiss");
    expect(keyIntent(altEnter, ctx()).kind).toBe("enter");
    expect(keyIntent(altBack, ctx()).kind).toBe("none");
    expect(keyIntent(key("Enter", "Enter", { altKey: true, shiftKey: true }), ctx({ notice: true })).kind).toBe("enter");
    expect(keyIntent(altEnter, ctx({ notice: true, view: "actions" })).kind).toBe("enter");
  });
});
