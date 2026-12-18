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

describe("fuzzyMatch", () => {
  it("does not piece a word together from the middles of other words", () => {
    expect(fuzzyMatch("blender", "durable rustic wooden squirrel feeder viewing window")).toBeNull();
    expect(fuzzyMatch("blender", "a double quote · Dependabot alert #143")).toBeNull();
    expect(fuzzyMatch("porter", "Report Center")).toBeNull();
    expect(fuzzyMatch("vg.no", "https://www.volkswagen.no/no/varebil/kampanje/id-buzz-cargo.html")).toBeNull();
    expect(fuzzyMatch("vg.no", "https://www.vg.no/")).not.toBeNull();
  });

  it("still matches substrings, initials and a skipped letter", () => {
    expect(fuzzyMatch("blender", "Electrolux Create 3 blender, 1,5 liter")).not.toBeNull();
    expect(fuzzyMatch("bfe", "Blender Fusion Elite 1200w")).not.toBeNull();
    expect(fuzzyMatch("blendr", "Blender Fusion Elite")).not.toBeNull();
    expect(fuzzyMatch("gh", "GitHub")).not.toBeNull();
  });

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

describe("fuzzyMatch piece limit", () => {
  it("rejects letters scattered across a long title", () => {
    expect(fuzzyMatch("porter", "Repositories – Artifact Registry – acme-core – Google Cloud console")).toBeNull();
    expect(fuzzyMatch("porter", "Postmark: Fast, Reliable Email Delivery Service | SMTP | API")).toBeNull();
    expect(fuzzyMatch("porter", "acme-styx-snap – Cloud Storage – Google Cloud console")).toBeNull();
  });

  it("still matches whole words and short abbreviations", () => {
    expect(fuzzyMatch("porter", "Porter Admin")).not.toBeNull();
    expect(fuzzyMatch("gha", "GitHub Actions")).not.toBeNull();
    expect(fuzzyMatch("gcs", "Google Cloud Storage")).not.toBeNull();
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

  it("ranks clean URL matches and drops letters scattered over a long title", () => {
    const out = rankByFields(pages, ["gitporter"], fields).map((r) => r.item.url);
    expect(out).toEqual([
      "https://github.com/acme/porter",
      "https://github.com/acme/porter/pulls",
      "https://github.com/acme/porter/pull/465",
    ]);
  });

  it("prefers the shortest text ending where the query ends", () => {
    expect(rank("porter", ["https://github.com/acme/porter/pulls", "https://github.com/acme/porter"])).toEqual([
      "https://github.com/acme/porter",
      "https://github.com/acme/porter/pulls",
    ]);
  });

  it("still ranks word-start abbreviations above mid-word hits", () => {
    expect(rank("gha", ["Ughast notes", "GitHub Actions"])).toEqual(["GitHub Actions", "Ughast notes"]);
  });
});
