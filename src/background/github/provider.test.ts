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
  repo("amedia/porter", { description: "Release tooling" }),
  repo("amedia/reporter-old", { archived: true }),
  repo("amedia-labs/portal", { pushedAt: "2026-06-01T00:00:00Z" }),
  repo("konkord-io/konkord-commander", { description: "Command palette for Chrome" }),
];

describe("rankRepos", () => {
  it("ranks by owner/name and highlights the match", () => {
    const top = rankRepos(repos, ["porter"], 5)[0];
    expect(top.repo.fullName).toBe("amedia/porter");
    expect(top.positions[0]).toEqual([7, 8, 9, 10, 11, 12]);
  });

  it("matches the owner part, so terms can narrow to an org", () => {
    expect(rankRepos(repos, ["labs", "port"], 5).map((r) => r.repo.fullName)).toEqual(["amedia-labs/portal"]);
  });

  it("searches descriptions too", () => {
    expect(rankRepos(repos, ["palette"], 5).map((r) => r.repo.fullName)).toEqual(["konkord-io/konkord-commander"]);
  });

  it("pushes archived repos below active ones", () => {
    const names = rankRepos(repos, ["porter"], 5).map((r) => r.repo.fullName);
    expect(names.indexOf("amedia/reporter-old")).toBeGreaterThan(names.indexOf("amedia/porter"));
  });
});

describe("pickRecentRepos", () => {
  it("keeps only recently opened repos this command covers, newest first", () => {
    const recent = [
      { id: "Konkord-IO/konkord-commander", openedAt: 3 },
      { id: "other/thing", openedAt: 2 },
      { id: "amedia/porter", openedAt: 1 },
    ];
    expect(pickRecentRepos(repos, recent, 10).map((r) => r.fullName)).toEqual(["konkord-io/konkord-commander", "amedia/porter"]);
  });
});
