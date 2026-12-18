import { describe, expect, it } from "vitest";
import { fuzzyMatch, matchFields, rankByFields, splitTerms, TITLE_WEIGHT, URL_WEIGHT } from "./fuzzy";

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

describe("fuzzyMatch: lowercase words appear as-is", () => {
  it("never pieces a word together from other words", () => {
    expect(fuzzyMatch("blender", "durable rustic wooden squirrel feeder viewing window")).toBeNull();
    expect(fuzzyMatch("blender", "a double quote · Dependabot alert #143")).toBeNull();
    expect(fuzzyMatch("porter", "Report Center")).toBeNull();
    expect(fuzzyMatch("porter", "Repositories – Artifact Registry – acme-core")).toBeNull();
    expect(fuzzyMatch("vg.no", "https://www.volkswagen.no/no/varebil/kampanje/id-buzz-cargo.html")).toBeNull();
  });

  it("finds the word anywhere, case ignored, with its positions", () => {
    expect(fuzzyMatch("vg.no", "https://www.vg.no/")?.positions).toEqual([12, 13, 14, 15, 16]);
    expect(fuzzyMatch("blender", "Electrolux Create 3 Blender, 1,5 liter")).not.toBeNull();
    expect(fuzzyMatch("hub", "GitHub")?.positions).toEqual([3, 4, 5]);
  });

  it("does not match initials or skipped letters in lowercase", () => {
    expect(fuzzyMatch("bfe", "Blender Fusion Elite")).toBeNull();
    expect(fuzzyMatch("blendr", "Blender Fusion Elite")).toBeNull();
    expect(fuzzyMatch("gh", "GitHub")).toBeNull();
  });

  it("ranks a whole word over a word start over a hump over a mid-word hit", () => {
    expect(rank("port", ["Airport", "PortalView", "MyPortal", "Port Said"])).toEqual(["Port Said", "PortalView", "MyPortal", "Airport"]);
  });

  it("picks the best occurrence, not the first", () => {
    expect(fuzzyMatch("docs", "adocsy dashboard - Google Docs")?.positions).toEqual([26, 27, 28, 29]);
  });
});

describe("fuzzyMatch: capitals match word starts (CamelHumps)", () => {
  it("matches initials and humps in order", () => {
    expect(fuzzyMatch("BFE", "Blender Fusion Elite 1200w")?.positions).toEqual([0, 8, 15]);
    expect(fuzzyMatch("BuCa", "ID. Buzz Cargo kampanje")?.positions).toEqual([4, 5, 9, 10]);
    expect(fuzzyMatch("GHA", "GitHub Actions")?.positions).toEqual([0, 3, 7]);
    expect(fuzzyMatch("gR", "GitHub repos")?.positions).toEqual([0, 7]);
  });

  it("never matches a hump in the middle of a word", () => {
    expect(fuzzyMatch("VG", "https://www.volkswagen.no/")).toBeNull();
  });

  it("still matches capitals as-is", () => {
    expect(fuzzyMatch("VG", "Forsiden - VG")?.positions).toEqual([11, 12]);
    expect(fuzzyMatch("Porter", "acme/porter")).not.toBeNull();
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

describe("rankByFields", () => {
  const items = [
    { name: "acme-api", note: "" },
    { name: "acme", note: "" },
    { name: "octocat", note: "acme helper" },
    { name: "unrelated", note: "" },
  ];
  const fields = (i: { name: string; note: string }) => [
    { text: i.name, weight: 1 },
    { text: i.note, weight: 0.5 },
  ];

  it("orders by score, best first, and drops non-matches", () => {
    const out = rankByFields(items, ["acme"], fields).map((r) => r.item.name);
    expect(out).toEqual(["acme", "acme-api", "octocat"]);
  });

  it("returns match positions per field", () => {
    const [top] = rankByFields(items, ["acme"], fields);
    expect(top.positions[0]).toEqual([0, 1, 2, 3]);
    expect(top.positions[1]).toEqual([]);
  });

  it("keeps only the top results with a limit", () => {
    expect(rankByFields(items, ["acme"], fields, { limit: 2 }).map((r) => r.item.name)).toEqual(["acme", "acme-api"]);
  });

  it("breaks equal scores with tieBreak", () => {
    const same = [{ name: "dup", note: "b" }, { name: "dup", note: "a" }];
    const out = rankByFields(same, ["dup"], fields, { tieBreak: (a, b) => a.note.localeCompare(b.note) });
    expect(out.map((r) => r.item.note)).toEqual(["a", "b"]);
  });

  it("lets adjust change the score", () => {
    const out = rankByFields(items, ["acme"], fields, { adjust: (i, score) => (i.name === "acme" ? score - 1000 : score) });
    expect(out.map((r) => r.item.name)).toEqual(["acme-api", "octocat", "acme"]);
  });
});

describe("title and URL weighting", () => {
  const pages = [
    { title: "feat(trails): guard the audit trail with Porter permissions by octocat · Pull Request #2699 · acme/api", url: "https://github.com/acme/api/pull/2699" },
    { title: "docs: plan options for the first-login gap by octocat · Pull Request #465 · acme/porter", url: "https://github.com/acme/porter/pull/465" },
    { title: "Porter", url: "https://github.com/acme/porter/pulls" },
    { title: "Porter", url: "https://github.com/acme/porter" },
  ];
  const fields = (p: { title: string; url: string }) => [
    { text: p.title, weight: TITLE_WEIGHT },
    { text: p.url, weight: URL_WEIGHT },
  ];

  it("ranks pages named after the word above pages that merely mention it", () => {
    const out = rankByFields(pages, ["porter"], fields).map((r) => r.item.url);
    expect(new Set(out.slice(0, 2))).toEqual(new Set(["https://github.com/acme/porter", "https://github.com/acme/porter/pulls"]));
  });

  it("prefers the shortest text ending where the query ends", () => {
    expect(rank("porter", ["https://github.com/acme/porter/pulls", "https://github.com/acme/porter"])).toEqual([
      "https://github.com/acme/porter",
      "https://github.com/acme/porter/pulls",
    ]);
  });

  it("matches capitals as initials but lowercase only as-is", () => {
    expect(rank("GHA", ["Ughast notes", "GitHub Actions"])).toEqual(["GitHub Actions", "Ughast notes"]);
    expect(rank("gha", ["Ughast notes", "GitHub Actions"])).toEqual(["Ughast notes"]);
  });
});
