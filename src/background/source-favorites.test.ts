import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CommandConfig } from "../shared/commands";
import { loadSourceRecents, removeSourceRecents, sourceRecentsKey, SOURCE_RECENTS_CAP, pushSourceRecent } from "../shared/source-recents";
import { removeSourceFavorites, sourceFavoriteKey, urlFavoriteKey } from "../shared/favorites";
import type { ResultItem } from "../shared/types";
import { createCustomSourceProvider, favoriteRows } from "./custom/provider";
import { searchWithFavorites, toggleFavorite } from "./favorites";
import { tabsProvider } from "./providers/tabs";

const SOURCE = "https://ops.acme.test/konkord";
const CMD = "cmd-acme";

let sync: Record<string, unknown> = {};
let local: Record<string, unknown> = {};
let tabs: chrome.tabs.Tab[] = [];
let answer: { items: unknown[] } = { items: [] };

/**
 * Builds one area of chrome.storage kept in memory, reading and writing
 * the given object.
 */
function area(read: () => Record<string, unknown>) {
  return {
    get: async (key?: string | null) => (key == null ? { ...read() } : key in read() ? { [key]: read()[key] } : {}),
    set: async (values: Record<string, unknown>) => void Object.assign(read(), values),
    remove: async (keys: string | string[]) => {
      for (const k of [keys].flat()) delete read()[k];
    },
  };
}

/**
 * Builds a tab of the given window, at its place in the tab bar.
 */
const tab = (id: number, windowId: number, index: number, url: string, active = false) =>
  ({ id, windowId, index, url, title: url.replace(/^https:\/\//, ""), active, pinned: false, lastAccessed: id }) as chrome.tabs.Tab;

/**
 * Lists the rows' headers and titles, to compare in assertions.
 */
const shape = (items: ResultItem[]) => items.map((i) => `${i.group ?? "-"} | ${i.title}`);

beforeEach(() => {
  sync = {};
  local = {};
  const session: Record<string, unknown> = {};
  tabs = [];
  vi.stubGlobal("chrome", {
    runtime: { getURL: (path: string) => `chrome-extension://test${path}` },
    storage: { sync: area(() => sync), local: area(() => local), session: area(() => session) },
    permissions: { contains: async () => true },
    tabs: { query: async () => tabs, get: async (id: number) => tabs.find((t) => t.id === id) },
    tabGroups: { query: async () => [] },
    windows: { getLastFocused: async () => ({ id: 1 }) },
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const body = url.includes("/search") ? answer : { konkord: 1, name: "Acme Ops", search: "/konkord/search" };
      return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("/tabs before you type", () => {
  it("shows a favorite tab in Favorites and also in its window, in tab-bar order, with the window's full count", async () => {
    tabs = [tab(11, 1, 0, "https://mail.octocat.test/", true), tab(12, 1, 1, "https://wiki.octocat.test/"), tab(13, 1, 2, "https://docs.acme.test/")];
    sync[`fav:${urlFavoriteKey("https://wiki.octocat.test/")}`] = { title: "Wiki", at: 1, order: 1 };
    const { items } = await searchWithFavorites(tabsProvider, "", 50, { tabId: 11 });
    expect(shape(items)).toEqual([
      "Favorites | wiki.octocat.test/",
      "This window · 3 tabs | mail.octocat.test/",
      "This window · 3 tabs | wiki.octocat.test/",
      "This window · 3 tabs | docs.acme.test/",
    ]);
  });
});

describe("custom source favorites", () => {
  const cmd = { id: CMD, type: "custom", prefix: "ops", label: "Acme Ops", custom: { url: SOURCE } } as CommandConfig;
  const billing = { id: "service:billing", title: "billing", subtitle: "Payments", url: "https://grafana.acme.test/d/billing" };
  const search = { id: "service:search", title: "search", subtitle: "Search API" };

  it("star any result by the command and its id, saving its subtitle and what it opens", async () => {
    const provider = createCustomSourceProvider(cmd);
    answer = { items: [billing, search] };
    const { items } = await searchWithFavorites(provider, "", 50, {});
    expect(items.map((i) => i.favoriteKey)).toEqual([sourceFavoriteKey(CMD, "service:billing"), sourceFavoriteKey(CMD, "service:search")]);
    expect(await toggleFavorite(items[0])).toBe("Added to favorites");
    expect(sync[`fav:${sourceFavoriteKey(CMD, "service:billing")}`]).toMatchObject({ title: "billing", subtitle: "Payments", url: billing.url });
  });

  it("show starred results first before you type, also when the source no longer lists them", async () => {
    const provider = createCustomSourceProvider(cmd);
    sync[`fav:${sourceFavoriteKey(CMD, "service:old")}`] = { title: "old", subtitle: "Retired", url: "https://old.acme.test/", at: 1, order: 1 };
    sync[`fav:${sourceFavoriteKey(CMD, "service:search")}`] = { title: "search", at: 2, order: 2 };
    sync[`fav:${sourceFavoriteKey("cmd-octocat", "service:search")}`] = { title: "other command", at: 3, order: 3 };
    answer = { items: [billing, search] };
    const { items } = await searchWithFavorites(provider, "", 50, {});
    expect(shape(items)).toEqual(["Favorites | old", "Favorites | search", "Results | billing"]);
    expect(items[0].subtitle).toBe("Retired");
  });

  it("rank starred results first while typing", async () => {
    const provider = createCustomSourceProvider(cmd);
    sync[`fav:${sourceFavoriteKey(CMD, "service:search")}`] = { title: "search", at: 1, order: 1 };
    answer = { items: [billing, search] };
    const { items } = await searchWithFavorites(provider, "ch", 50, {});
    expect(shape(items)).toEqual(["- | search", "- | billing"]);
    expect(items[0].favorite).toBe(true);
  });

  it("open a favorite the source no longer lists from the URL saved with it", async () => {
    const provider = createCustomSourceProvider(cmd);
    sync[`fav:${sourceFavoriteKey(CMD, "service:old")}`] = { title: "old", url: "https://old.acme.test/", at: 1, order: 1 };
    const opened = vi.fn(async () => ({ id: 5, windowId: 1 }));
    vi.stubGlobal("chrome", { ...(globalThis as unknown as { chrome: object }).chrome, tabs: { create: opened, get: async () => null }, windows: { getLastFocused: async () => null } });
    const [row] = favoriteRows(CMD, [{ key: sourceFavoriteKey(CMD, "service:old"), title: "old", url: "https://old.acme.test/", at: 1, order: 1 }], () => undefined, SOURCE);
    await provider.open(row, "newTab", {});
    expect(opened).toHaveBeenCalledWith(expect.objectContaining({ url: "https://old.acme.test/" }));
  });

  it("are removed with their command", async () => {
    sync[`fav:${sourceFavoriteKey(CMD, "a")}`] = { title: "a", at: 1 };
    sync[`fav:${sourceFavoriteKey("cmd-octocat", "a")}`] = { title: "a", at: 1 };
    await removeSourceFavorites(CMD);
    expect(Object.keys(sync)).toEqual([`fav:${sourceFavoriteKey("cmd-octocat", "a")}`]);
  });
});

describe("custom source typing and recents", () => {
  const cmd = { id: CMD, type: "custom", prefix: "ops", label: "Acme Ops", custom: { url: SOURCE } } as CommandConfig;
  const billing = { id: "service:billing", title: "billing", subtitle: "Payments", url: "https://grafana.acme.test/d/billing" };
  const search = { id: "service:search", title: "search", subtitle: "Search API", url: "https://grafana.acme.test/d/search" };

  /**
   * Replaces the chrome tabs API with one that records created tabs, so a
   * provider can open a result.
   */
  function stubOpen(): void {
    vi.stubGlobal("chrome", { ...(globalThis as unknown as { chrome: object }).chrome, tabs: { create: vi.fn(async () => ({ id: 5, windowId: 1 })), get: async () => null }, windows: { getLastFocused: async () => null } });
  }

  it("typing also finds a saved favorite the source does not return, ranked first, without duplicates", async () => {
    const provider = createCustomSourceProvider(cmd);
    sync[`fav:${sourceFavoriteKey(CMD, "service:old")}`] = { title: "old billing", subtitle: "Retired", url: "https://old.acme.test/", at: 1, order: 1 };
    sync[`fav:${sourceFavoriteKey(CMD, "service:billing")}`] = { title: "billing", at: 2, order: 2 };
    sync[`fav:${sourceFavoriteKey(CMD, "service:unrelated")}`] = { title: "unrelated", at: 3, order: 3 };
    answer = { items: [search, billing] };
    const { items } = await searchWithFavorites(provider, "bill", 50, {});
    expect(items.map((i) => i.title)).toEqual(["billing", "old billing", "search"]);
    expect(items.filter((i) => i.title === "billing")).toHaveLength(1);
    expect(items[1].subtitle).toBe("Retired");
    expect(items.slice(0, 2).every((i) => i.favorite)).toBe(true);
  });

  it("remember results opened with ↵, newest first, and list them as Recents before you type", async () => {
    const provider = createCustomSourceProvider(cmd);
    answer = { items: [billing, search] };
    stubOpen();
    const { items } = await searchWithFavorites(provider, "", 50, {});
    await provider.open(items[0], "newTab", {});
    await provider.open(items[1], "newTab", {});
    await provider.open(items[0], "newTab", {});
    expect((await loadSourceRecents(CMD)).map((r) => r.id)).toEqual(["service:billing", "service:search"]);
    answer = { items: [] };
    const after = await searchWithFavorites(provider, "", 50, {});
    expect(shape(after.items)).toEqual(["Recents | billing", "Recents | search"]);
    expect(after.items[0].subtitle).toBe("Payments");
  });

  it("leave favorites out of Recents and list an opened result the source no longer sends from what was saved", async () => {
    const provider = createCustomSourceProvider(cmd);
    sync[`fav:${sourceFavoriteKey(CMD, "service:billing")}`] = { title: "billing", at: 1, order: 1 };
    local[sourceRecentsKey(CMD)] = [
      { id: "service:billing", title: "billing", subtitle: "Payments", url: billing.url, openedAt: 3 },
      { id: "service:gone", title: "gone", subtitle: "Old", url: "https://gone.acme.test/", openedAt: 2 },
    ];
    answer = { items: [] };
    const { items } = await searchWithFavorites(provider, "", 50, {});
    expect(shape(items)).toEqual(["Favorites | billing", "Recents | gone"]);
    expect(items[1].subtitle).toBe("Old");
  });

  it("remember a result opened with an Open action", async () => {
    const provider = createCustomSourceProvider(cmd);
    answer = { items: [{ id: "service:docs", title: "docs", subtitle: "Handbook", actions: [{ id: "web", type: "open", label: "Open docs", url: "https://docs.acme.test/" }] }] };
    stubOpen();
    const { items } = await searchWithFavorites(provider, "", 50, {});
    await provider.runAction?.(items[0], "src:web", undefined, "newTab", {});
    expect(await loadSourceRecents(CMD)).toMatchObject([{ id: "service:docs", url: "https://docs.acme.test/" }]);
  });

  it("cap the list and are removed with their command", async () => {
    let list = pushSourceRecent([], { id: "0", title: "0", subtitle: "", url: "", openedAt: 0 });
    for (let i = 1; i <= SOURCE_RECENTS_CAP + 5; i++) list = pushSourceRecent(list, { id: String(i), title: "x", subtitle: "", url: "", openedAt: i });
    expect(list).toHaveLength(SOURCE_RECENTS_CAP);
    expect(list[0].id).toBe(String(SOURCE_RECENTS_CAP + 5));
    local[sourceRecentsKey(CMD)] = list;
    local[sourceRecentsKey("cmd-octocat")] = list;
    await removeSourceRecents(CMD);
    expect(Object.keys(local)).toEqual([sourceRecentsKey("cmd-octocat")]);
  });
});
