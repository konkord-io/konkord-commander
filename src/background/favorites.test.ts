import { describe, expect, it } from "vitest";
import { canBeFavorite, normalizeFavorites, repoFavoriteKey, urlFavoriteKey } from "../shared/favorites";
import type { Provider, ResultItem } from "../shared/types";
import { arrangeFavorites, FAVORITES_GROUP, markNoActions } from "./favorites";

/**
 * Builds a minimal result row for a page URL, optionally under a header.
 */
function row(id: string, group?: string, extra: Partial<ResultItem> = {}): ResultItem {
  return {
    id,
    providerId: "p",
    title: id,
    subtitle: "",
    titleMatches: [],
    subtitleMatches: [],
    detailMatches: [],
    favoriteKey: urlFavoriteKey(`https://${id}.test/`),
    group,
    ...extra,
  };
}

const keyOf = (id: string): string => urlFavoriteKey(`https://${id}.test/`);

describe("arrangeFavorites", () => {
  it("puts a Favorites group after the Actions and leaves favorites out of the groups below", () => {
    const action = row("add", "Actions", { actionId: "add", favoriteKey: undefined });
    const items = [action, row("a", "Recents"), row("b", "Recents")];
    const out = arrangeFavorites(items, [row("b"), row("c")], new Set([keyOf("b"), keyOf("c")]), true);
    expect(out.map((i) => [i.id, i.group, !!i.favorite])).toEqual([
      ["add", "Actions", false],
      ["b", FAVORITES_GROUP, true],
      ["c", FAVORITES_GROUP, true],
      ["a", "Recents", false],
    ]);
  });

  it("moves matching favorites first while typing, under a header only when results have headers", () => {
    const keys = new Set([keyOf("b")]);
    expect(arrangeFavorites([row("a"), row("b")], [], keys, false).map((i) => [i.id, i.group, !!i.favorite])).toEqual([
      ["b", undefined, true],
      ["a", undefined, false],
    ]);
    expect(arrangeFavorites([row("a", "Docs"), row("b", "Work")], [], keys, false).map((i) => [i.id, i.group])).toEqual([
      ["b", FAVORITES_GROUP],
      ["a", "Docs"],
    ]);
  });

  it("keeps favorites in a folder's own listing, and matching folders above the favorites", () => {
    const keys = new Set([keyOf("b")]);
    const listed = arrangeFavorites([row("b", "Recents"), row("b", "Bookmarks bar", { listed: true })], [row("b")], keys, true);
    expect(listed.map((i) => [i.id, i.group])).toEqual([
      ["b", FAVORITES_GROUP],
      ["b", "Bookmarks bar"],
    ]);
    const typed = arrangeFavorites([row("f", "Folders", { folder: true, favoriteKey: undefined }), row("a", "Bookmarks"), row("b", "Bookmarks")], [], keys, false);
    expect(typed.map((i) => [i.id, i.group])).toEqual([
      ["f", "Folders"],
      ["b", FAVORITES_GROUP],
      ["a", "Bookmarks"],
    ]);
  });

  it("leaves results alone when none are favorites", () => {
    const items = [row("a", "Recents")];
    expect(arrangeFavorites(items, [], new Set([keyOf("z")]), true)).toEqual(items);
  });
});

describe("favorite keys", () => {
  it("name repos case-insensitively and pages by URL", () => {
    expect(repoFavoriteKey("Octocat/Hello-World")).toBe("repo:octocat/hello-world");
    expect(urlFavoriteKey("https://acme.test/")).toBe("url:https://acme.test/");
  });
});

describe("canBeFavorite", () => {
  it("allows real pages and leaves out blank, New Tab and extension pages", () => {
    expect(canBeFavorite("https://acme.test/")).toBe(true);
    expect(canBeFavorite("chrome://settings/")).toBe(true);
    expect(canBeFavorite("about:blank")).toBe(false);
    expect(canBeFavorite("chrome://newtab/")).toBe(false);
    expect(canBeFavorite("chrome-extension://abc/options.html")).toBe(false);
    expect(canBeFavorite("")).toBe(false);
  });
});

describe("markNoActions", () => {
  const plain = { id: "x", label: "X", placeholder: "", search: async () => [], open: async () => {} } as Provider;

  it("marks rows of a source without actions, except rows that can be favorites", () => {
    const out = markNoActions(plain, [row("a"), row("b", undefined, { favoriteKey: undefined })]);
    expect(out.map((i) => !!i.noActions)).toEqual([false, true]);
  });

  it("leaves rows of a source with actions alone", () => {
    const items = [row("a", undefined, { favoriteKey: undefined })];
    expect(markNoActions({ ...plain, actions: async () => [] }, items)).toBe(items);
  });
});

describe("normalizeFavorites", () => {
  it("keeps valid entries oldest first and drops junk and duplicates", () => {
    expect(
      normalizeFavorites([
        { key: "url:b", title: "B", at: 2 },
        { key: "url:a", title: "A", at: 1 },
        { key: "url:a", title: "dup", at: 3 },
        { title: "no key" },
        "junk",
      ]),
    ).toEqual([
      { key: "url:a", title: "A", at: 1 },
      { key: "url:b", title: "B", at: 2 },
    ]);
    expect(normalizeFavorites("nope")).toEqual([]);
  });
});
