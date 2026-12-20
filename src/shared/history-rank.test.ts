import { describe, expect, it } from "vitest";
import { frecency, rankHistory, type HistoryPage } from "./history-rank";

const NOW = Date.UTC(2026, 11, 17, 12);
const DAY = 24 * 60 * 60 * 1000;

/**
 * Builds a history page visited a number of days ago, a number of times.
 */
function page(url: string, title: string, daysAgo: number, visitCount: number): HistoryPage {
  return { url, title, lastVisitTime: NOW - daysAgo * DAY, visitCount };
}

const repo = page("https://github.com/acme/porter", "Porter", 0.1, 40);
const pulls = page("https://github.com/acme/porter/pulls", "Porter", 2, 6);
const pr = page("https://github.com/acme/porter/pull/644", "Porter", 0, 1);
const oldPr = page("https://github.com/acme/porter/pull/601", "Porter", 25, 1);
const apiPr = page("https://github.com/acme/api/pull/12", "Use Porter permissions in the audit trail", 1, 2);

/**
 * Ranks the pages for a query with one strategy and returns their URLs.
 */
function urls(sort: Parameters<typeof rankHistory>[2], query: string, pages: HistoryPage[]): string[] {
  return rankHistory(pages, query.split(" "), sort, 50, NOW).map((r) => r.item.url!);
}

describe("matching", () => {
  it("finds vg.no among many pages on volkswagen.no", () => {
    const vw = Array.from({ length: 30 }, (_, i) => page(`https://www.volkswagen.no/no/varebil/kampanje/id-buzz-cargo.html?campaign=${i}`, "ID. Buzz Cargo kampanje | Spar opptil 100 000 kr", 0.5, 3));
    const vg = page("https://www.vg.no/", "Forsiden - VG", 0, 1);
    for (const sort of ["frecency", "match", "url", "recent"] as const) expect(urls(sort, "vg.no", [...vw, vg])).toEqual([vg.url]);
  });
});

describe("frecency", () => {
  it("is 1 for a page visited often today and 0 for one seen once long ago", () => {
    expect(frecency(page("a", "", 0, 32), NOW)).toBeCloseTo(1);
    expect(frecency(page("a", "", 40, 0), NOW)).toBe(0);
  });

  it("grows with visits and with recency", () => {
    expect(frecency(page("a", "", 1, 20), NOW)).toBeGreaterThan(frecency(page("a", "", 1, 2), NOW));
    expect(frecency(page("a", "", 1, 5), NOW)).toBeGreaterThan(frecency(page("a", "", 20, 5), NOW));
  });
});

describe("rankHistory", () => {
  it("keeps only pages that match every word, then close matches below them, whatever the strategy", () => {
    for (const sort of ["frecency", "match", "url", "recent"] as const) {
      const ranked = rankHistory([repo, pulls, pr], ["porter", "pulls"], sort, 50, NOW);
      expect(ranked.map((r) => [r.item.url, !!r.close])).toEqual([
        ["https://github.com/acme/porter/pulls", false],
        [pr.url, true],
      ]);
    }
  });

  it("Most recent puts the newest visit first", () => {
    expect(urls("recent", "porter", [oldPr, repo, pr, pulls])).toEqual([pr.url, repo.url, pulls.url, oldPr.url]);
  });

  it("URL first puts the repo before its subpages and pages that only mention it", () => {
    expect(urls("url", "porter", [apiPr, pr, pulls, repo])[0]).toBe(repo.url);
    expect(urls("url", "porter", [apiPr, pr, pulls, repo]).at(-1)).toBe(apiPr.url);
  });

  it("Best match breaks equal scores by the newest visit", () => {
    expect(urls("match", "porter", [oldPr, pr])).toEqual([pr.url, oldPr.url]);
  });

  it("Frecency lifts the page you use most among equal matches", () => {
    expect(urls("frecency", "porter", [oldPr, pr, pulls, repo])).toEqual([repo.url, pulls.url, pr.url, oldPr.url]);
  });

  it("Frecency never lifts a poor match over a much better one", () => {
    const habit = page("https://monitor.acme.test/", "Teleporter monitoring", 0, 500);
    const exact = page("https://acme.test/porter", "Porter", 20, 1);
    expect(urls("frecency", "porter", [habit, exact])).toEqual([exact.url, habit.url]);
  });
});
