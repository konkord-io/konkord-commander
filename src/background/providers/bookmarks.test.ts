import { describe, expect, it } from "vitest";
import { folderHeading, groupInOrder, inScope, normalizeUrl, pickRecent, toDisplayUrl, type BookmarkEntry } from "./bookmarks";
import { pushRecent } from "./recent";

/**
 * Builds a bookmark entry whose id, title and URL derive from one name.
 */
function bm(name: string, dateAdded: number): BookmarkEntry {
  const url = `https://${name}.test/`;
  return { id: name, title: name, url, displayUrl: toDisplayUrl(url), path: "Bar", folderIds: ["1"], folderTitles: ["Bar"], dateAdded };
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
  it("lists palette-opened bookmarks first, newest first", () => {
    const recent = [{ id: "a", openedAt: 20 }, { id: "c", openedAt: 10 }];
    expect(ids(pickRecent(entries, recent, 3))).toEqual(["a", "c", "e"]);
  });

  it("keeps the most recently opened bookmark on top, even if it is the page you are on", () => {
    const recent = [{ id: "a", openedAt: 20 }, { id: "b", openedAt: 10 }];
    expect(ids(pickRecent(entries, recent, 3))).toEqual(["a", "b", "e"]);
  });

  it("fills up with recently added bookmarks without duplicates", () => {
    const recent = [{ id: "e", openedAt: 20 }];
    expect(ids(pickRecent(entries, recent, 10))).toEqual(["e", "d", "c", "b", "a"]);
  });

  it("skips opens of bookmarks that were deleted", () => {
    const recent = [{ id: "gone", openedAt: 30 }, { id: "b", openedAt: 10 }];
    expect(ids(pickRecent(entries, recent, 2))).toEqual(["b", "e"]);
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

describe("folderHeading", () => {
  /**
   * Builds a bookmark inside the given folders, outermost first.
   */
  const at = (folderIds: string[], folderTitles: string[]) => ({ ...bm("x", 1), folderIds, folderTitles });

  it("names the path below the chosen folder", () => {
    const prod = at(["0", "1", "proj", "styx", "prod"], ["", "Bar", "Projects", "Styx platform", "Prod"]);
    expect(folderHeading(prod, ["proj"])).toBe("Styx platform › Prod");
  });

  it("uses the chosen folder's name for bookmarks directly in it", () => {
    expect(folderHeading(at(["0", "1", "proj"], ["", "Bar", "Projects"]), ["proj"])).toBe("Projects");
  });

  it("groups under the outermost chosen folder when nested folders are both chosen", () => {
    const prod = at(["0", "proj", "styx", "prod"], ["", "Projects", "Styx platform", "Prod"]);
    expect(folderHeading(prod, ["prod", "proj"])).toBe("Styx platform › Prod");
  });
});

describe("groupInOrder", () => {
  it("keeps groups in order of their first item and items in order within a group", () => {
    const items = ["a1", "b1", "a2", "c1", "b2"];
    expect(groupInOrder(items, (s) => s[0])).toEqual(["a1", "a2", "b1", "b2", "c1"]);
  });
});
