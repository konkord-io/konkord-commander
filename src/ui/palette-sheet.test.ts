import { describe, expect, it } from "vitest";
import { KEY_VIEW_TITLES } from "../shared/shortcut-list";
import type { ResultItem } from "../shared/types";
import { createSheet, keysView, sheetIntent, withGroupFirst } from "./palette-sheet";

/**
 * Builds a stub key press with no modifiers unless given.
 */
function key(k: string, code = "", extra: Partial<KeyboardEvent> = {}): KeyboardEvent {
  return { key: k, code, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...extra } as KeyboardEvent;
}

/**
 * Builds a sheet row in a group.
 */
function row(id: string, group: string): ResultItem {
  return { id, providerId: "builtin:keys", title: id, subtitle: "", titleMatches: [], subtitleMatches: [], detailMatches: [], group };
}

describe("withGroupFirst", () => {
  it("moves one group to the front and keeps the order inside the groups", () => {
    const rows = [row("a", "A"), row("b1", "B"), row("c", "C"), row("b2", "B")];
    expect(withGroupFirst(rows, "B").map((r) => r.id)).toEqual(["b1", "b2", "a", "c"]);
  });
});

describe("keysView", () => {
  it("names the group for each view", () => {
    expect(keysView("commands", "")).toBe("commands");
    expect(keysView("confirm", "")).toBe("actions");
    expect(keysView("pick", "")).toBe("forms");
    expect(keysView("results", "builtin:history")).toBe("stacks");
    expect(keysView("results", "builtin:bookmarks")).toBe("results");
  });
});

describe("sheetIntent", () => {
  it("scrolls rows with ↑↓ and ⌃N/⌃P, and pages with PgUp/PgDn", () => {
    expect(sheetIntent(key("ArrowDown"), "Mod+K", true)).toEqual({ kind: "sheet-scroll", by: "row", direction: 1 });
    expect(sheetIntent(key("p", "KeyP", { ctrlKey: true }), "Mod+K", true)).toEqual({ kind: "sheet-scroll", by: "row", direction: -1 });
    expect(sheetIntent(key("PageDown"), "Mod+K", true)).toEqual({ kind: "sheet-scroll", by: "page", direction: 1 });
  });

  it("takes ↵ and the actions chord and does nothing with them", () => {
    expect(sheetIntent(key("Enter"), "Mod+K", true)).toEqual({ kind: "sheet-ignore" });
    expect(sheetIntent(key("k", "KeyK", { metaKey: true }), "Mod+K", true)).toEqual({ kind: "sheet-ignore" });
  });

  it("leaves other keys, and arrows with modifiers, to the palette", () => {
    expect(sheetIntent(key("ArrowDown", "", { shiftKey: true }), "Mod+K", true)).toBeNull();
    expect(sheetIntent(key("n", "KeyN", { ctrlKey: true, shiftKey: true }), "Mod+K", true)).toBeNull();
    expect(sheetIntent(key("Escape"), "Mod+K", true)).toBeNull();
  });
});

describe("createSheet", () => {
  it("remembers the query to return to only when coming from elsewhere", () => {
    const sheet = createSheet();
    expect(sheet.canReturn).toBe(false);
    sheet.open("stacks", "/history foo", false);
    sheet.open("results", "/keys ", true);
    expect(sheet.canReturn).toBe(true);
    expect(sheet.order([row("x", "X"), row("r", KEY_VIEW_TITLES.results)]).map((r) => r.id)).toEqual(["r", "x"]);
    expect(sheet.leave()).toBe("/history foo");
    expect(sheet.canReturn).toBe(false);
    expect(sheet.order([row("x", "X"), row("r", KEY_VIEW_TITLES.results)]).map((r) => r.id)).toEqual(["x", "r"]);
  });
});
