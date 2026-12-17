import { rankByFields, TITLE_WEIGHT, URL_WEIGHT, type FuzzyField, type Ranked } from "./fuzzy";

export const HISTORY_SORTS = ["frecency", "match", "url", "recent"] as const;
export type HistorySort = (typeof HISTORY_SORTS)[number];

export const HISTORY_SORT_NOTES: Record<HistorySort, string> = {
  frecency: "Good matches you visit often and recently come first.",
  match: "The best match on title and URL comes first; the newest visit breaks ties.",
  url: "Matches in the URL count most, and the shortest URL wins, so sites and repos come before their subpages.",
  recent: "Every page that matches all your words, newest visit first.",
};

export interface HistoryPage {
  title?: string;
  url?: string;
  lastVisitTime?: number;
  visitCount?: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const URL_FIRST_TITLE_WEIGHT = 0.6;
const URL_FIRST_URL_WEIGHT = 1;
const FRECENCY_BOOST = 0.3;
const FRECENCY_RECENT_DAYS = 30;
const FRECENCY_VISITS_FULL = 32;

/**
 * Rates how much a page is part of your habits, from 0 to 1: half from how
 * often you visited it (on a log scale, full at 32 visits) and half from how
 * recently (full today, nothing after 30 days).
 */
export function frecency(page: HistoryPage, now: number): number {
  const visits = Math.min(1, Math.log2(1 + (page.visitCount ?? 0)) / Math.log2(1 + FRECENCY_VISITS_FULL));
  const ageDays = Math.max(0, (now - (page.lastVisitTime ?? 0)) / DAY_MS);
  const recency = Math.max(0, 1 - ageDays / FRECENCY_RECENT_DAYS);
  return (visits + recency) / 2;
}

/**
 * Orders two pages newest visit first.
 */
function newestFirst(a: HistoryPage, b: HistoryPage): number {
  return (b.lastVisitTime ?? 0) - (a.lastVisitTime ?? 0);
}

/**
 * Picks the fields a strategy searches and how much each counts: URL first
 * weighs the URL above the title, the others weigh the title higher.
 */
function fieldsFor(sort: HistorySort): (page: HistoryPage) => FuzzyField[] {
  const [titleWeight, urlWeight] = sort === "url" ? [URL_FIRST_TITLE_WEIGHT, URL_FIRST_URL_WEIGHT] : [TITLE_WEIGHT, URL_WEIGHT];
  return (page) => [
    { text: page.title ?? "", weight: titleWeight },
    { text: page.url ?? "", weight: urlWeight },
  ];
}

/**
 * Ranks history pages for the typed words with the chosen strategy. Every
 * strategy keeps only pages that match all words. Best match and URL first
 * sort by match score, newest visit breaking ties; Most recent sorts the
 * matches newest first; Frecency raises the match score by up to 30% for
 * pages you visit often and recently, so habits reorder close matches but
 * never lift a poor match over a much better one.
 */
export function rankHistory<T extends HistoryPage>(
  pages: T[],
  terms: string[],
  sort: HistorySort,
  limit: number,
  now: number = Date.now(),
): Ranked<T>[] {
  const fields = fieldsFor(sort);
  if (sort === "recent") {
    return rankByFields(pages, terms, fields)
      .sort((a, b) => newestFirst(a.item, b.item))
      .slice(0, limit);
  }
  return rankByFields(pages, terms, fields, {
    limit,
    tieBreak: newestFirst,
    adjust: sort === "frecency" ? (page, score) => score * (1 + FRECENCY_BOOST * frecency(page, now)) : undefined,
  });
}
