import { describe, expect, it } from "vitest";
import { pickRecent, toDisplayUrl, type BookmarkEntry } from "./bookmarks";
import { pushRecent } from "./recent";

/**
 * Builds a bookmark entry whose id, title and URL derive from one name.
 */
function bm(name: string, dateAdded: number): BookmarkEntry {
  const url = `https://${name}.test/`;
  return { id: name, title: name, url, displayUrl: toDisplayUrl(url), path: "Bar", dateAdded };
}

const entries = [bm("a", 1), bm("b", 2), bm("c", 3), bm("d", 4), bm("e", 5)];
const ids = (list: BookmarkEntry[]) => list.map((e) => e.id);

describe("pickRecent", () => {
  it("lists palette-opened bookmarks first, newest first", () => {
    const recent = [{ id: "a", openedAt: 20 }, { id: "c", openedAt: 10 }];
    expect(ids(pickRecent(entries, recent, undefined, 3))).toEqual(["a", "c", "e"]);
  });

  it("fills up with recently added bookmarks without duplicates", () => {
    const recent = [{ id: "e", openedAt: 20 }];
    expect(ids(pickRecent(entries, recent, undefined, 10))).toEqual(["e", "d", "c", "b", "a"]);
  });

  it("leaves out the current page, ignoring scheme, www and trailing slash", () => {
    const recent = [{ id: "a", openedAt: 20 }, { id: "b", openedAt: 10 }];
    expect(ids(pickRecent(entries, recent, "http://www.a.test", 3))).toEqual(["b", "e", "d"]);
  });

  it("skips opens of bookmarks that were deleted", () => {
    const recent = [{ id: "gone", openedAt: 30 }, { id: "b", openedAt: 10 }];
    expect(ids(pickRecent(entries, recent, undefined, 2))).toEqual(["b", "e"]);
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
