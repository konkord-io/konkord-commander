import { describe, expect, it } from "vitest";
import { fuzzyMatch, matchFields, splitTerms } from "./fuzzy";

/**
 * Ranks a list of candidate strings for a query, best first, dropping
 * non-matches.
 */
function rank(query: string, candidates: string[]): string[] {
  return candidates
    .map((c) => ({ c, m: fuzzyMatch(query, c) }))
    .filter((x) => x.m)
    .sort((a, b) => b.m!.score - a.m!.score)
    .map((x) => x.c);
}

describe("fuzzyMatch", () => {
  it("matches subsequences case-insensitively and reports positions", () => {
    expect(fuzzyMatch("gh", "GitHub")?.positions).toEqual([0, 3]);
  });

  it("returns null when the query is not a subsequence", () => {
    expect(fuzzyMatch("xyz", "GitHub")).toBeNull();
  });

  it("prefers word-boundary matches over mid-word ones", () => {
    expect(rank("gd", ["bigdata", "Google Docs"])[0]).toBe("Google Docs");
  });

  it("prefers consecutive matches over scattered ones", () => {
    expect(rank("hub", ["xhxuxbx", "xxhubxx"])[0]).toBe("xxhubxx");
  });

  it("ranks a camelCase substring above scattered mid-word hits", () => {
    expect(rank("hub", ["shrub hobby", "GitHub"])[0]).toBe("GitHub");
  });

  it("picks the best alignment, not the first", () => {
    const m = fuzzyMatch("docs", "dashboard - Google Docs");
    expect(m?.positions).toEqual([19, 20, 21, 22]);
  });

  it("rewards camelCase humps", () => {
    expect(rank("pr", ["paper", "pullRequests"])[0]).toBe("pullRequests");
  });
});

describe("matchFields", () => {
  const fields = (title: string, url: string, path: string) => [
    { text: title, weight: 1 },
    { text: url, weight: 0.6 },
    { text: path, weight: 0.45 },
  ];

  it("requires every term to match some field", () => {
    expect(matchFields(["jira", "zzz"], fields("Jira board", "jira.example.com", "Work"))).toBeNull();
  });

  it("lets terms hit different fields and records positions per field", () => {
    const m = matchFields(["board", "work"], fields("Jira board", "jira.example.com", "Bar / Work"));
    expect(m?.positions[0]).toEqual([5, 6, 7, 8, 9]);
    expect(m?.positions[2]).toEqual([6, 7, 8, 9]);
  });
});

describe("splitTerms", () => {
  it("splits on whitespace and drops empties", () => {
    expect(splitTerms("  foo   bar ")).toEqual(["foo", "bar"]);
  });
});
