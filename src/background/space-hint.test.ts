import { describe, expect, it } from "vitest";
import type { ResultItem } from "../shared/types";
import { arrangeCloseMatches, CLOSE_GROUP } from "./providers/rows";
import { spaceHint, spaceVariants } from "./space-hint";

/**
 * Builds a bare result row with the given id, close flag and group.
 */
function row(id: string, close = false, group?: string): ResultItem {
  return { id, providerId: "test", title: id, subtitle: "", titleMatches: [], subtitleMatches: [], detailMatches: [], ...(close ? { close } : {}), ...(group ? { group } : {}) };
}

describe("spaceVariants", () => {
  it("puts one space before each inner capital", () => {
    expect(spaceVariants("AliExVi")).toEqual(["AliEx Vi", "Ali ExVi"]);
    expect(spaceVariants("shop AliEx")).toEqual(["shop Ali Ex"]);
  });

  it("has nothing to try without inner capitals", () => {
    expect(spaceVariants("aliexpress vivaldi")).toEqual([]);
  });
});

describe("spaceHint", () => {
  it("suggests the first version that finds something as typed", async () => {
    const hint = await spaceHint("AliExVi", async (q) => ({ items: q === "AliEx Vi" ? [row("AliExpress")] : [] }));
    expect(hint).toBe("AliEx Vi");
  });

  it("does not count close matches", async () => {
    expect(await spaceHint("AliExVi", async () => ({ items: [row("AliExpress", true)] }))).toBeUndefined();
  });
});

describe("arrangeCloseMatches", () => {
  it("puts close matches last, under their own header, even a favorite first", () => {
    const items = [row("fav", true, "Favorites"), row("exact", false, "Bookmarks")];
    expect(arrangeCloseMatches(items).map((i) => [i.id, i.group])).toEqual([
      ["exact", "Bookmarks"],
      ["fav", CLOSE_GROUP],
    ]);
  });

  it("drops close matches when 3 or more rows match as typed", () => {
    const items = [row("a"), row("b"), row("x", true), row("c")];
    expect(arrangeCloseMatches(items).map((i) => i.id)).toEqual(["a", "b", "c"]);
  });

  it("keeps at most 5 close matches", () => {
    const items = Array.from({ length: 8 }, (_, i) => row(`c${i}`, true));
    expect(arrangeCloseMatches(items)).toHaveLength(5);
  });
});
