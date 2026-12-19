import { describe, expect, it } from "vitest";
import { createStackState } from "./palette-stacks";
import type { ResultItem } from "../shared/types";

/**
 * Builds a plain result row for the tests.
 */
function page(id: string, group?: string): ResultItem {
  return { id, providerId: "builtin:history", title: id, subtitle: "", titleMatches: [], subtitleMatches: [], detailMatches: [], group };
}

/**
 * Builds a stack row holding the given pages, folded unless startOpen.
 */
function stack(id: string, pages: ResultItem[], startOpen = false): ResultItem {
  return { ...page(id, "Today"), stack: { name: id, count: pages.length, items: pages, startOpen } };
}

describe("createStackState", () => {
  const a = stack("a", [page("a1"), page("a2")]);
  const b = stack("b", [page("b1")], true);
  const rows = [page("x", "Today"), a, b];

  it("starts each stack the way it says and never opens a plain row", () => {
    const state = createStackState();
    expect(state.isOpen(a)).toBe(false);
    expect(state.isOpen(b)).toBe(true);
    expect(state.isOpen(rows[0])).toBe(false);
  });

  it("lists the pages of open stacks under their row, in its group and marked", () => {
    const state = createStackState();
    expect(state.expand(rows).map((r) => r.id)).toEqual(["x", "a", "b", "b1"]);
    const inside = state.expand(rows)[3];
    expect(inside.inStack).toBe("b");
    expect(inside.group).toBe("Today");
  });

  it("toggles one stack, forces a direction and reports when nothing changed", () => {
    const state = createStackState();
    expect(state.toggle(a)).toBe(true);
    expect(state.isOpen(a)).toBe(true);
    expect(state.toggle(a, true)).toBe(false);
    expect(state.toggle(b, false)).toBe(true);
    expect(state.isOpen(b)).toBe(false);
    expect(state.toggle(rows[0])).toBe(false);
    expect(state.expand(rows).map((r) => r.id)).toEqual(["x", "a", "a1", "a2", "b"]);
  });

  it("opens and folds every stack at once", () => {
    const state = createStackState();
    state.setAll(rows, true);
    expect([state.isOpen(a), state.isOpen(b)]).toEqual([true, true]);
    state.setAll(rows, false);
    expect([state.isOpen(a), state.isOpen(b)]).toEqual([false, false]);
    expect(state.expand(rows).map((r) => r.id)).toEqual(["x", "a", "b"]);
  });
});
