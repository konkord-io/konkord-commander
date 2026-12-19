import { describe, expect, it } from "vitest";
import { urlFavoriteKey } from "../shared/favorites";
import type { ResultItem } from "../shared/types";
import { groupCounts } from "../shared/group-counts";
import { arrangeBeforeTyping, arrangeWhileTyping, LIST_IDS, listContents, listOfFolder, listRow, matchListName, type BeforeTyping } from "./lists";

/**
 * Builds a minimal result row for a page URL, optionally under a header.
 */
function row(id: string, group?: string, extra: Partial<ResultItem> = {}): ResultItem {
  return {
    id,
    providerId: "p",
    title: id,
    subtitle: `https://${id}.test/`,
    titleMatches: [],
    subtitleMatches: [],
    detailMatches: [],
    favoriteKey: urlFavoriteKey(`https://${id}.test/`),
    group,
    ...extra,
  };
}

/**
 * Names a row's favorite key from its id, as row() does.
 */
const keyOf = (id: string): string => urlFavoriteKey(`https://${id}.test/`);

/**
 * Lists the rows' ids, headers and titles, to compare in assertions.
 */
const shape = (items: ResultItem[]) => items.map((i) => [i.id, i.group, i.title]);

/**
 * Builds the input of arrangeBeforeTyping: an action, a listing of three
 * bookmarks, seven favorites and six recents, shown 5 and 5 unless changed.
 */
function before(change: Partial<BeforeTyping> = {}): BeforeTyping {
  const favorites = ["f1", "f2", "f3", "f4", "f5", "f6", "f7"].map((id) => row(id));
  return {
    providerId: "p",
    items: [row("add", "Actions", { actionId: "add", favoriteKey: undefined }), row("bar1", "Bookmarks bar", { listed: true }), row("f1", "Bookmarks bar", { listed: true })],
    favorites,
    recents: ["r1", "f2", "r2", "r3", "r4", "r5", "r6"].map((id) => row(id)),
    keys: new Set(favorites.map((f) => f.favoriteKey ?? "")),
    favoritesShown: 5,
    recentsShown: 5,
    ...change,
  };
}

describe("arrangeBeforeTyping", () => {
  it("puts Actions, then 5 favorites and 5 recents, each ending with an All row, above the listing", () => {
    expect(shape(arrangeBeforeTyping(before()))).toEqual([
      ["add", "Actions", "add"],
      ["f1", "Favorites", "f1"],
      ["f2", "Favorites", "f2"],
      ["f3", "Favorites", "f3"],
      ["f4", "Favorites", "f4"],
      ["f5", "Favorites", "f5"],
      [LIST_IDS.favorites, "Favorites", "All favorites"],
      ["r1", "Recents", "r1"],
      ["r2", "Recents", "r2"],
      ["r3", "Recents", "r3"],
      ["r4", "Recents", "r4"],
      ["r5", "Recents", "r5"],
      [LIST_IDS.recents, "Recents", "All recents"],
      ["bar1", "Bookmarks bar", "bar1"],
      ["f1", "Bookmarks bar", "f1"],
    ]);
  });

  it("gives the capped groups their whole size for the header count", () => {
    const counts = groupCounts(arrangeBeforeTyping(before()), false);
    expect(counts.map((c) => [c.group, c.text])).toEqual([
      ["Actions", null],
      ["Favorites", "7"],
      ["Recents", "6"],
      ["Bookmarks bar", "2"],
    ]);
  });

  it("says how many more there are and how many in all", () => {
    const out = arrangeBeforeTyping(before());
    expect(out.find((i) => i.title === "All favorites")?.subtitle).toBe("2 more · 7 in all");
    expect(out.find((i) => i.title === "All recents")?.subtitle).toBe("1 more · 7 in all");
    const all = out.find((i) => i.title === "All favorites");
    expect(all).toMatchObject({ folder: true, list: true, lineIcon: "star" });
  });

  it("shows every one with All and no All row", () => {
    const out = arrangeBeforeTyping(before({ favoritesShown: Infinity, recentsShown: Infinity }));
    expect(out.filter((i) => i.group === "Favorites")).toHaveLength(7);
    expect(out.filter((i) => i.group === "Recents")).toHaveLength(6);
    expect(out.some((i) => i.list)).toBe(false);
  });

  it("replaces a list set to Off with its row in a Lists group above the listing", () => {
    const out = arrangeBeforeTyping(before({ favoritesShown: 0, recentsShown: 0 }));
    expect(shape(out)).toEqual([
      ["add", "Actions", "add"],
      [LIST_IDS.favorites, "Lists", "Favorites"],
      [LIST_IDS.recents, "Lists", "Recents"],
      ["bar1", "Bookmarks bar", "bar1"],
      ["f1", "Bookmarks bar", "f1"],
    ]);
    expect(out[1].subtitle).toBe("7 pages");
    expect(out[2]).toMatchObject({ subtitle: "7 pages", lineIcon: "history", folder: true });
  });

  it("counts in the source's own word", () => {
    const out = arrangeBeforeTyping(before({ favoritesShown: 0, favorites: [row("x")], noun: "repo" }));
    expect(out.find((i) => i.id === LIST_IDS.favorites)?.subtitle).toBe("1 repo");
  });

  it("leaves a list out for a source that does not have it, and an empty group out", () => {
    const out = arrangeBeforeTyping(before({ favorites: undefined, recents: [] }));
    expect(out.some((i) => i.group === "Favorites" || i.group === "Recents" || i.list)).toBe(false);
  });

  it("leaves shown favorites out of the rows below, but not out of a folder's own listing", () => {
    const out = arrangeBeforeTyping(before({ items: [row("f1", "Orgs"), row("f1", "Bookmarks bar", { listed: true })], recents: undefined }));
    expect(out.filter((i) => i.id === "f1").map((i) => i.group)).toEqual(["Favorites", "Bookmarks bar"]);
  });

  it("keeps a favorite tab in its window too, so the window lists every tab in tab-bar order", () => {
    const items = [row("t1", "This window · 3 tabs", { listed: true }), row("f2", "This window · 3 tabs", { listed: true }), row("t3", "This window · 3 tabs", { listed: true })];
    const out = arrangeBeforeTyping(before({ items, recents: undefined }));
    expect(out.filter((i) => i.group === "This window · 3 tabs").map((i) => i.id)).toEqual(["t1", "f2", "t3"]);
    expect(out.filter((i) => i.id === "f2").map((i) => i.group)).toEqual(["Favorites", "This window · 3 tabs"]);
  });

  it("gives listing rows without a header the source's own header when groups show above them", () => {
    const items = [row("a"), row("b", "Services")];
    const out = arrangeBeforeTyping(before({ items, recents: undefined, resultsGroup: "Results" }));
    expect(out.filter((i) => i.id === "a" || i.id === "b").map((i) => i.group)).toEqual(["Results", "Services"]);
    const plain = arrangeBeforeTyping(before({ items, favorites: [], recents: undefined, resultsGroup: "Results" }));
    expect(plain.map((i) => i.group)).toEqual([undefined, "Services"]);
  });
});

describe("arrangeWhileTyping", () => {
  const keys = new Set([keyOf("b")]);

  it("moves matching favorites first, under a header only when results have headers", () => {
    expect(arrangeWhileTyping({ items: [row("a"), row("b")], keys }).map((i) => [i.id, i.group, !!i.favorite])).toEqual([
      ["b", undefined, true],
      ["a", undefined, false],
    ]);
    expect(arrangeWhileTyping({ items: [row("a", "Docs"), row("b", "Work")], keys }).map((i) => [i.id, i.group])).toEqual([
      ["b", "Favorites"],
      ["a", "Docs"],
    ]);
  });

  it("puts matching lists and folders above the favorites, and gives the other results the source's header", () => {
    const lists = [listRow("p", "favorites", "Favorites", "7 pages", "Folders")];
    const out = arrangeWhileTyping({ items: [row("f", "Folders", { folder: true, favoriteKey: undefined }), row("a"), row("b")], keys, lists, resultsGroup: "Bookmarks" });
    expect(out.map((i) => [i.id, i.group])).toEqual([
      [LIST_IDS.favorites, "Folders"],
      ["f", "Folders"],
      ["b", "Favorites"],
      ["a", "Bookmarks"],
    ]);
  });

  it("keeps the order of a source whose order means something, only starring favorites", () => {
    const out = arrangeWhileTyping({ items: [row("a", "Today"), row("b", "Today")], keys, inPlace: true });
    expect(out.map((i) => [i.id, i.group, !!i.favorite])).toEqual([
      ["a", "Today", false],
      ["b", "Today", true],
    ]);
  });

  it("stars favorites inside stacks too", () => {
    const stack = row("s", "Today", { favoriteKey: undefined, stack: { name: "s", count: 1, items: [row("b")] } });
    expect(arrangeWhileTyping({ items: [stack], keys, inPlace: true })[0].stack?.items[0].favorite).toBe(true);
  });
});

describe("matchListName", () => {
  it("matches when every typed word is in the name, ignoring case", () => {
    expect(matchListName("Favorites", "fav")).toEqual([0, 1, 2]);
    expect(matchListName("Favorites", "ORIT")).toEqual([3, 4, 5, 6]);
    expect(matchListName("Recents", "rec")).toEqual([0, 1, 2]);
    expect(matchListName("Favorites", "fav acme")).toBeNull();
    expect(matchListName("Favorites", "  ")).toBeNull();
  });
});

describe("listOfFolder", () => {
  it("tells the Favorites and Recents lists from other folders", () => {
    expect(listOfFolder(LIST_IDS.favorites)).toBe("favorites");
    expect(listOfFolder(LIST_IDS.recents)).toBe("recents");
    expect(listOfFolder("12")).toBeUndefined();
    expect(listOfFolder(undefined)).toBeUndefined();
  });
});

describe("listContents", () => {
  const rows = ["acme-dashboard", "mail", "grafana"].map((id) => row(id));

  it("lists every row in order with the list as the chip, and lets Favorites be reordered", () => {
    const out = listContents("favorites", rows, "", 50, new Set([keyOf("mail")]));
    expect(out.items.map((i) => [i.id, i.group, !!i.favorite, i.listed])).toEqual([
      ["acme-dashboard", "Favorites", false, true],
      ["mail", "Favorites", true, true],
      ["grafana", "Favorites", false, true],
    ]);
    expect(out).toMatchObject({ folder: [{ id: LIST_IDS.favorites, title: "Favorites" }], placeholder: "Search in Favorites", reorderable: true });
    expect(listContents("recents", rows, "", 50, new Set()).reorderable).toBeUndefined();
  });

  it("loads more as you scroll", () => {
    const out = listContents("recents", rows, "", 2, new Set());
    expect(out.items).toHaveLength(2);
    expect(out.more).toBe(true);
  });

  it("searches inside the list while typing, and cannot be reordered then", () => {
    const out = listContents("favorites", rows, "graf", 50, new Set());
    expect(out.items.map((i) => i.id)).toEqual(["grafana"]);
    expect(out.items[0].titleMatches.length).toBeGreaterThan(0);
    expect(out.reorderable).toBeUndefined();
    expect(listContents("favorites", rows, "zzz", 50, new Set()).message).toBe("Nothing in Favorites matches");
    expect(listContents("favorites", [], "", 50, new Set()).message).toBe("No favorites yet");
  });
});
