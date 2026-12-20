import { describe, expect, it } from "vitest";
import { canBeFavorite, nextOrder, normalizeFavorites, repoFavoriteKey, savedInfo, sourceFavoriteKey, sourceItemOfFavoriteKey, swapFavorites, urlFavoriteKey } from "../shared/favorites";
import type { Provider, ResultItem } from "../shared/types";
import { BULK_ADD_ID, BULK_REMOVE_ID, favoriteBulkActions, markNoActions, pickFields } from "./favorites";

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
    expect(canBeFavorite("javascript:alert(1)")).toBe(false);
    expect(canBeFavorite(" JavaScript:alert(1)")).toBe(false);
    expect(canBeFavorite("java\tscript:alert(1)")).toBe(false);
    expect(canBeFavorite("data:text/html,x")).toBe(false);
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

describe("favoriteBulkActions", () => {
  it("counts each page once, adding those not saved and removing those that are", () => {
    const items = [row("a"), row("a"), row("b"), row("c"), row("d", undefined, { favoriteKey: undefined })];
    const saved = new Set([urlFavoriteKey("https://c.test/")]);
    const actions = favoriteBulkActions(items, saved);
    expect(actions.map((a) => [a.id, a.label])).toEqual([
      [BULK_ADD_ID, "Add 2 pages to favorites"],
      [BULK_REMOVE_ID, "Remove 1 page from favorites"],
    ]);
  });

  it("says just the number without a noun, and leaves out what has nothing to count", () => {
    expect(favoriteBulkActions([row("a"), row("b")], new Set(), null).map((a) => a.label)).toEqual(["Add 2 to favorites"]);
    expect(favoriteBulkActions([row("a", undefined, { favoriteKey: undefined })], new Set())).toEqual([]);
  });
});

describe("normalizeFavorites", () => {
  it("keeps valid entries oldest first when they have no order yet, and drops junk and duplicates", () => {
    expect(
      normalizeFavorites([
        { key: "url:b", title: "B", at: 2 },
        { key: "url:a", title: "A", at: 1 },
        { key: "url:a", title: "dup", at: 3 },
        { title: "no key" },
        "junk",
      ]),
    ).toEqual([
      { key: "url:a", title: "A", at: 1, order: 1 },
      { key: "url:b", title: "B", at: 2, order: 2 },
    ]);
    expect(normalizeFavorites("nope")).toEqual([]);
  });

  it("lists favorites in your own order, whenever they were marked", () => {
    const list = normalizeFavorites([
      { key: "url:a", title: "A", at: 1, order: 30 },
      { key: "url:b", title: "B", at: 2, order: 10 },
      { key: "url:c", title: "C", at: 3 },
    ]);
    expect(list.map((f) => f.key)).toEqual(["url:c", "url:b", "url:a"]);
  });
});

describe("favorite order", () => {
  const favs = normalizeFavorites([
    { key: "url:a", title: "A", at: 100, order: 100 },
    { key: "url:b", title: "B", at: 200, order: 200 },
    { key: "url:c", title: "C", at: 300, order: 300 },
  ]);

  it("puts a new favorite after every other one, also when another computer's clock is ahead", () => {
    expect(nextOrder(favs, 1000)).toBe(1000);
    expect(nextOrder(favs, 50)).toBe(301);
    expect(nextOrder([], 50)).toBe(50);
  });

  it("swaps two favorites' places and writes only those two", () => {
    const change = swapFavorites(favs, "url:c", "url:b");
    expect(change.map((f) => [f.key, f.order])).toEqual([
      ["url:c", 200],
      ["url:b", 300],
    ]);
    const after = normalizeFavorites(favs.map((f) => change.find((c) => c.key === f.key) ?? f));
    expect(after.map((f) => f.key)).toEqual(["url:a", "url:c", "url:b"]);
  });

  it("numbers every favorite anew when the two share a place, keeping titles and times", () => {
    const same = normalizeFavorites([
      { key: "url:a", title: "A", at: 5 },
      { key: "url:b", title: "B", at: 5 },
      { key: "url:c", title: "C", at: 9 },
    ]);
    const change = swapFavorites(same, "url:b", "url:a");
    expect(normalizeFavorites(change).map((f) => [f.key, f.order, f.title, f.at])).toEqual([
      ["url:b", 0, "B", 5],
      ["url:a", 1, "A", 5],
      ["url:c", 2, "C", 9],
    ]);
  });

  it("changes nothing for a key that is not a favorite", () => {
    expect(swapFavorites(favs, "url:a", "url:zzz")).toEqual([]);
    expect(swapFavorites(favs, "url:a", "url:a")).toEqual([]);
  });
});

describe("custom source favorites", () => {
  it("are named by the command and the result's id, and read back only for that command", () => {
    const key = sourceFavoriteKey("cmd-acme", "service:billing");
    expect(key).toBe("src:cmd-acme:service:billing");
    expect(sourceItemOfFavoriteKey(key, "cmd-acme")).toBe("service:billing");
    expect(sourceItemOfFavoriteKey(key, "cmd-octocat")).toBeUndefined();
    expect(sourceItemOfFavoriteKey("url:https://acme.test/", "cmd-acme")).toBeUndefined();
    expect(sourceItemOfFavoriteKey("src:cmd-acme:", "cmd-acme")).toBeUndefined();
  });

  it("keep the subtitle and URL saved with them, and drop anything else", () => {
    const [f] = normalizeFavorites([{ key: "src:cmd-acme:x", title: "billing", at: 1, subtitle: "Payments", url: "https://grafana.acme.test/d/billing", extra: 1 }]);
    expect(f).toEqual({ key: "src:cmd-acme:x", title: "billing", at: 1, order: 1, subtitle: "Payments", url: "https://grafana.acme.test/d/billing" });
    const [g] = normalizeFavorites([{ key: "src:cmd-acme:y", title: "y", at: 1, subtitle: 3, url: "" }]);
    expect(g).toEqual({ key: "src:cmd-acme:y", title: "y", at: 1, order: 1 });
  });

  it("save no URL too long to sync", () => {
    expect(savedInfo({ subtitle: "s", url: `https://acme.test/${"a".repeat(3000)}` })).toEqual({ subtitle: "s" });
    expect(savedInfo(undefined)).toEqual({});
    expect(savedInfo({ subtitle: "s", url: "javascript:alert(1)" })).toEqual({ subtitle: "s" });
    expect(savedInfo({ url: "data:text/html,x" })).toEqual({});
  });
});

describe("pickFields", () => {
  it("tells the palette how a source counts its picks and what ↵ does with them", () => {
    const base = { id: "p", label: "P", placeholder: "", search: async () => [], open: async () => undefined } satisfies Provider;
    expect(pickFields(base)).toEqual({ multiSelect: true });
    expect(pickFields({ ...base, listNoun: "tab" })).toEqual({ multiSelect: true, pickNoun: "tab" });
    expect(pickFields({ ...base, listNoun: "page", pickNoun: "bookmark", pickMixedNoun: "item", picksToActions: true })).toEqual({
      multiSelect: true,
      pickNoun: "bookmark",
      pickMixedNoun: "item",
      picksToActions: true,
    });
  });
});
