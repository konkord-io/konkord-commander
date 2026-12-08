import { describe, expect, it } from "vitest";
import type { RepoSummary } from "../../shared/github-api";
import { pickRecentRepos, rankRepos } from "./provider";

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
