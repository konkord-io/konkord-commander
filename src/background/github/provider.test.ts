import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RepoSummary } from "../../shared/github-api";
import type { CommandConfig } from "../../shared/commands";
import type { ResultItem, SearchResult } from "../../shared/types";
import { byLastPush, openedSubtitle, createGithubProvider, ownerItem, ownerSubtitle, pickRecentRepos, rankRepos } from "./provider";

const store = vi.hoisted(() => {
  const data: Record<string, unknown> = {};
  const area = {
    get: async (key: string | null) => (key === null ? { ...data } : key in data ? { [key]: data[key] } : {}),
    set: async (values: Record<string, unknown>) => {
      Object.assign(data, values);
    },
    remove: async (keys: string[]) => {
      for (const k of keys) delete data[k];
    },
  };
  (globalThis as Record<string, unknown>).chrome = {
    storage: { local: area, sync: area, session: area, onChanged: { addListener: () => {} } },
    runtime: { getURL: (path: string) => `chrome-extension://test${path}` },
  };
  return data;
});

const opened = vi.hoisted(() => [] as string[]);

vi.mock("../../shared/tokens", () => ({
  loadCommandTokens: async () => ({ acme: { token: "t", login: "octocat" }, octocat: { token: "t", login: "octocat" } }),
}));

vi.mock("../open", () => ({
  openUrl: async (url: string) => {
    opened.push(url);
  },
}));

/**
 * Builds a repo summary with sensible defaults.
 */
function repo(fullName: string, extra: Partial<RepoSummary> = {}): RepoSummary {
  return { fullName, description: null, private: true, archived: false, fork: false, pushedAt: "2026-01-01T00:00:00Z", ...extra };
}

const repos = [
  repo("acme/porter", { description: "Release tooling" }),
  repo("acme/reporter-old", { archived: true }),
  repo("acme-labs/portal", { pushedAt: "2026-06-01T00:00:00Z" }),
  repo("konkord-io/konkord-commander", { description: "Command palette for Chrome" }),
];

describe("rankRepos", () => {
  it("ranks by owner/name and highlights the match", () => {
    const top = rankRepos(repos, ["porter"], 5)[0];
    expect(top.repo.fullName).toBe("acme/porter");
    expect(top.positions[0]).toEqual([5, 6, 7, 8, 9, 10]);
  });

  it("matches the owner part, so terms can narrow to an org", () => {
    expect(rankRepos(repos, ["labs", "port"], 5).map((r) => r.repo.fullName)).toEqual(["acme-labs/portal"]);
  });

  it("searches descriptions too", () => {
    expect(rankRepos(repos, ["palette"], 5).map((r) => r.repo.fullName)).toEqual(["konkord-io/konkord-commander"]);
  });

  it("pushes archived repos below active ones", () => {
    const names = rankRepos(repos, ["porter"], 5).map((r) => r.repo.fullName);
    expect(names.indexOf("acme/reporter-old")).toBeGreaterThan(names.indexOf("acme/porter"));
  });
});

describe("pickRecentRepos", () => {
  it("keeps only recently opened repos this command covers, newest first", () => {
    const recent = [
      { id: "Konkord-IO/konkord-commander", openedAt: 3 },
      { id: "other/thing", openedAt: 2 },
      { id: "acme/porter", openedAt: 1 },
    ];
    expect(pickRecentRepos(["acme", "konkord-io"], repos, recent, 10).map((r) => r.fullName)).toEqual([
      "konkord-io/konkord-commander",
      "acme/porter",
    ]);
  });

  it("lists recent repos of the command's owners even before their list is cached", () => {
    const picked = pickRecentRepos(["acme"], [], [{ id: "acme/new-thing", openedAt: 1 }, { id: "other/x", openedAt: 0 }], 10);
    expect(picked.map((r) => [r.fullName, r.partial])).toEqual([["acme/new-thing", true]]);
  });
});

describe("openedSubtitle", () => {
  it("says when an uncached recent repo was opened", () => {
    const now = 10_000_000_000;
    expect(openedSubtitle(now - 20_000, now)).toBe("Opened just now");
    expect(openedSubtitle(now - 5 * 60_000, now)).toBe("Opened 5 min ago");
    expect(openedSubtitle(now - 2 * 3_600_000, now)).toBe("Opened 2 h ago");
    expect(openedSubtitle(now - 3 * 86_400_000, now)).toBe("Opened 3 days ago");
  });

  it("keeps when the repo was opened on the partial repo", () => {
    expect(pickRecentRepos(["acme"], [], [{ id: "acme/new-thing", openedAt: 42 }], 10)[0].openedAt).toBe(42);
  });
});

describe("byLastPush", () => {
  it("lists the most recently pushed repos first and never-pushed ones last", () => {
    const list = [repo("acme/a", { pushedAt: "2026-01-01T00:00:00Z" }), repo("acme/b", { pushedAt: null }), repo("acme/c", { pushedAt: "2026-05-01T00:00:00Z" })];
    expect(byLastPush(list).map((r) => r.fullName)).toEqual(["acme/c", "acme/a", "acme/b"]);
  });
});

describe("rankRepos inside an org", () => {
  it("matches the name without owner/, so positions fit the short title", () => {
    const top = rankRepos([repo("acme/porter")], ["port"], 5, true)[0];
    expect(top.positions[0]).toEqual([0, 1, 2, 3]);
  });
});

describe("owner rows", () => {
  it("say what they are and how many repos they hold once cached", () => {
    expect(ownerSubtitle("Organization", 8)).toBe("Organization · 8 repos");
    expect(ownerSubtitle("User", 1)).toBe("User · 1 repo");
    expect(ownerSubtitle("Organization", null)).toBe("Organization");
    expect(ownerSubtitle(null, null)).toBe("GitHub");
  });

  it("are folder rows with their own keys and no actions-key hint in the info", () => {
    const row = ownerItem("gh", "acme", "Organization", 3);
    expect(row.folder).toBe(true);
    expect(row.detail).toBeUndefined();
    expect(row.group).toBe("Orgs and users");
    expect(row.folderKeys).toEqual({
      enterLabel: "Show repos",
      openLabel: "Open on GitHub",
      actionsLabel: "More pages",
      actionsTitle: "Pages for “acme”",
      loadingText: "Loading acme's repos…",
      placeholder: "Search acme repos",
    });
  });
});

describe("GitHub provider", () => {
  const cmd: CommandConfig = { id: "gh", prefix: "gha", label: "GitHub", type: "github", github: { owners: ["acme", "octocat"] } } as CommandConfig;
  const acme = Array.from({ length: 7 }, (_, i) => repo(`acme/r${i}`, { pushedAt: `2026-0${i + 1}-01T00:00:00Z`, description: i === 2 ? "Web site" : null }));

  beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k];
    opened.length = 0;
    store["ghRepos:gh:acme"] = { fetchedAt: Date.now(), repos: acme, ownerType: "Organization" };
  });

  /**
   * Runs a search and returns its result in the SearchResult shape.
   */
  async function search(query: string, limit: number, folderId?: string): Promise<SearchResult> {
    const found = await createGithubProvider(cmd).search(query, limit, {}, folderId);
    return Array.isArray(found) ? { items: found } : found;
  }

  it("lists the orgs and users with a count only when cached", async () => {
    const { items } = await search("", 50);
    expect(items.map((i) => [i.title, i.subtitle])).toEqual([
      ["acme", "Organization · 7 repos"],
      ["octocat", "GitHub"],
    ]);
  });

  it("lists an entered org's repos most recently pushed first, short titles, and loads more", async () => {
    const result = await search("", 5, "owner:acme");
    expect(result.folder).toEqual([{ id: "owner:acme", title: "acme" }]);
    expect(result.placeholder).toBe("Search acme repos");
    expect(result.more).toBe(true);
    expect(result.items.map((i) => i.title)).toEqual(["r6", "r5", "r4", "r3", "r2"]);
    expect(result.items[0].id).toBe("acme/r6");
    expect(result.items[0].group).toBe("acme · most recently pushed");
    expect((await search("", 10, "owner:acme")).more).toBeUndefined();
  });

  it("searches only the entered org's repos", async () => {
    store["ghRepos:gh:octocat"] = { fetchedAt: Date.now(), repos: [repo("octocat/web-thing")], ownerType: "User" };
    const result = await search("web", 10, "owner:acme");
    expect(result.items.map((i) => i.id)).toEqual(["acme/r2"]);
    expect(result.items[0].group).toBe("In acme");
  });

  it("shows matching orgs above the repos while typing at the top level", async () => {
    store["ghRepos:gh:octocat"] = { fetchedAt: Date.now(), repos: [repo("octocat/hello")], ownerType: "User" };
    const { items } = await search("octo", 10);
    expect(items.map((i: ResultItem) => [i.title, i.group])).toEqual([
      ["octocat", "Orgs and users"],
      ["octocat/hello", "Repos"],
    ]);
    expect(items[0].titleMatches).toEqual([0, 1, 2, 3]);
    const plain = await search("r3", 10);
    expect(plain.items.map((i) => [i.title, i.group])).toEqual([["acme/r3", undefined]]);
  });

  it("opens an org on GitHub without adding a recent, and lists Open on GitHub first in ⌘K", async () => {
    const provider = createGithubProvider(cmd);
    const row = ownerItem("gh", "acme", "Organization", 7);
    await provider.open(row, "current", {});
    expect(opened).toEqual(["https://github.com/acme"]);
    expect(Object.keys(store).some((k) => k.toLowerCase().includes("recent"))).toBe(false);
    const actions = await provider.actions?.(row, {});
    expect(actions?.[0]).toMatchObject({ id: "openOwner", label: "Open on GitHub", shortcut: "↵" });
    expect(actions?.[1].label).toBe("Repositories");
  });
});
