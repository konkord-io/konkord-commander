import { describe, expect, it } from "vitest";
import { groupCounts } from "./group-counts";
import type { ResultItem } from "./types";

/**
 * Builds a minimal result row for the tests.
 */
function row(id: string, group?: string, extra: Partial<ResultItem> = {}): ResultItem {
  return { id, providerId: "t", title: id, subtitle: "", titleMatches: [], subtitleMatches: [], detailMatches: [], group, ...extra };
}

/**
 * Builds a stack row holding the given number of pages.
 */
function stack(id: string, group: string, count: number): ResultItem {
  return row(id, group, { stack: { name: id, count, items: [] } });
}

describe("groupCounts", () => {
  it("counts the rows under each header", () => {
    const out = groupCounts([row("a", "Today"), row("b", "Today"), row("c", "Yesterday")], false);
    expect(out).toEqual([
      { group: "Today", text: "2" },
      { group: "Yesterday", text: "1" },
    ]);
  });

  it("counts a stack as its pages and skips the rows of an open stack", () => {
    const s = stack("s", "Today", 4);
    const out = groupCounts([s, row("p1", "Today", { inStack: "s" }), row("p2", "Today", { inStack: "s" }), row("x", "Today")], false);
    expect(out[0].text).toBe("5");
  });

  it("gives no count to Actions", () => {
    expect(groupCounts([row("a", "Actions"), row("b", "Folders")], false).map((g) => g.text)).toEqual([null, "1"]);
  });

  it("shows the whole size of a capped group", () => {
    const out = groupCounts([row("a", "Favorites", { groupTotal: 7 }), row("b", "Favorites", { groupTotal: 7 }), row("c", "Other")], true);
    expect(out.map((g) => g.text)).toEqual(["7", "1+"]);
  });

  it("adds a plus to the last group only while more can load", () => {
    const items = [row("a", "Today"), row("b", "Yesterday"), row("c", "Yesterday")];
    expect(groupCounts(items, true).map((g) => g.text)).toEqual(["1", "2+"]);
    expect(groupCounts(items, false).map((g) => g.text)).toEqual(["1", "2"]);
  });

  it("starts a new header when rows without a group come between", () => {
    const out = groupCounts([row("a", "Today"), row("b"), row("c", "Today")], false);
    expect(out.map((g) => g.text)).toEqual(["1", "1"]);
  });
});
