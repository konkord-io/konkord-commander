import { describe, expect, it } from "vitest";
import { favoritePages, normalizeUrl, pickRecent } from "./bookmarks";
import { normalizeFavorites, repoFavoriteKey, urlFavoriteKey } from "../../shared/favorites";
import { inScope, type BookmarkEntry } from "./bookmark-tree";
import { pushRecent } from "./recent";

/**
 * Builds a bookmark entry whose id, title and URL derive from one name.
 */
function bm(name: string, dateAdded: number): BookmarkEntry {
  const url = `https://${name}.test/`;
  return { id: name, title: name, url, path: "Bar", parentId: "1", folderIds: ["1"], dateAdded };
}

describe("inScope", () => {
  const nested = { ...bm("x", 1), folderIds: ["1", "work", "work-infra"] };

  it("matches bookmarks in a chosen folder at any depth", () => {
    expect(inScope(nested, ["work"])).toBe(true);
    expect(inScope(nested, ["work-infra"])).toBe(true);
  });

  it("rejects bookmarks outside the chosen folders, and allows all with no scope", () => {
    expect(inScope(nested, ["personal"])).toBe(false);
    expect(inScope(nested, [])).toBe(true);
  });
});

const entries = [bm("a", 1), bm("b", 2), bm("c", 3), bm("d", 4), bm("e", 5)];

/**
 * Lists the ids of bookmark entries, to compare order in assertions.
 */
const ids = (list: BookmarkEntry[]) => list.map((e) => e.id);

describe("pickRecent", () => {
  it("lists palette-opened bookmarks, newest first, up to the limit", () => {
    const recent = [{ id: "a", openedAt: 20 }, { id: "c", openedAt: 10 }, { id: "d", openedAt: 5 }];
    expect(ids(pickRecent(entries, recent, 2))).toEqual(["a", "c"]);
  });

  it("never fills up with bookmarks that were not opened from the palette", () => {
    expect(ids(pickRecent(entries, [{ id: "e", openedAt: 20 }], 10))).toEqual(["e"]);
    expect(pickRecent(entries, [], 10)).toEqual([]);
  });

  it("skips opens of bookmarks that were deleted or are out of scope, and repeats", () => {
    const recent = [{ id: "gone", openedAt: 30 }, { id: "b", openedAt: 10 }, { id: "b", openedAt: 5 }];
    expect(ids(pickRecent(entries, recent, 5))).toEqual(["b"]);
  });
});

describe("normalizeUrl", () => {
  it("adds https:// when no scheme is typed", () => {
    expect(normalizeUrl("github.com/konkord-io")).toBe("https://github.com/konkord-io");
    expect(normalizeUrl("  localhost:3000/x ")).toBe("https://localhost:3000/x");
  });

  it("keeps an explicit scheme", () => {
    expect(normalizeUrl("http://example.com")).toBe("http://example.com/");
    expect(normalizeUrl("chrome://extensions")).toBe("chrome://extensions");
  });

  it("rejects text that is not a URL", () => {
    expect(() => normalizeUrl("")).toThrow("Enter a URL");
    expect(() => normalizeUrl("not a url")).toThrow("is not a valid URL");
    expect(() => normalizeUrl("hello")).toThrow("is not a valid URL");
  });
});

describe("pushRecent", () => {
  it("moves a reopened bookmark to the front and caps the list", () => {
    const list = [{ id: "a", openedAt: 1 }, { id: "b", openedAt: 2 }, { id: "c", openedAt: 3 }];
    expect(pushRecent(list, "b", 9, 3)).toEqual([
      { id: "b", openedAt: 9 },
      { id: "a", openedAt: 1 },
      { id: "c", openedAt: 3 },
    ]);
    expect(pushRecent(list, "z", 9, 2).map((r) => r.id)).toEqual(["z", "a"]);
  });
});

describe("favoritePages", () => {
  const favorites = normalizeFavorites([
    { key: urlFavoriteKey("https://c.test/"), title: "C", at: 1, order: 1 },
    { key: urlFavoriteKey("https://mail.octocat.test/"), title: "Mail", at: 2, order: 2 },
    { key: repoFavoriteKey("acme/porter"), title: "acme/porter", at: 3, order: 3 },
    { key: urlFavoriteKey("https://a.test/"), title: "A", at: 4, order: 0 },
  ]);

  it("lists every starred page in your order, bookmarked or not, and leaves repos out", () => {
    const out = favoritePages(favorites, entries, true).map((p) => ("entry" in p ? p.entry.id : p.url));
    expect(out).toEqual(["a", "c", "https://mail.octocat.test/"]);
  });

  it("lists only bookmarks in a folder command", () => {
    const out = favoritePages(favorites, entries, false).map((p) => ("entry" in p ? p.entry.id : p.url));
    expect(out).toEqual(["a", "c"]);
  });
});
