import { describe, expect, it } from "vitest";
import { createPicks, pagesOf } from "./palette-picks";
import type { ResultItem } from "../shared/types";

/**
 * Builds a plain history page for the tests.
 */
function page(id: string): ResultItem {
  return { id, providerId: "builtin:history", title: id, subtitle: "", titleMatches: [], subtitleMatches: [], detailMatches: [] };
}

const p1 = page("p1");
const p2 = page("p2");
const p3 = page("p3");
const s1 = page("s1");
const s2 = page("s2");
const stack: ResultItem = { ...page("stack"), stack: { name: "stack", count: 2, items: [s1, s2] } };

describe("pagesOf", () => {
  it("is the row itself, or every page of a stack", () => {
    expect(pagesOf(p1)).toEqual([p1]);
    expect(pagesOf(stack)).toEqual([s1, s2]);
  });
});

describe("createPicks", () => {
  it("toggles a page, or forces it on or off", () => {
    const picks = createPicks();
    picks.toggle(p1);
    expect(picks.has(p1)).toBe(true);
    expect(picks.size).toBe(1);
    picks.toggle(p1, true);
    expect(picks.size).toBe(1);
    picks.toggle(p1);
    expect(picks.has(p1)).toBe(false);
    picks.toggle(p1, false);
    expect(picks.size).toBe(0);
  });

  it("picks a stack as all its pages, and counts it picked only when all are", () => {
    const picks = createPicks();
    picks.toggle(s1);
    expect(picks.has(stack)).toBe(false);
    picks.toggle(stack);
    expect(picks.has(stack)).toBe(true);
    expect(picks.size).toBe(2);
    picks.toggle(stack);
    expect(picks.size).toBe(0);
  });

  it("picks a range and lists the pages in the order they were picked", () => {
    const picks = createPicks();
    picks.toggle(p2);
    picks.span([p1, p2, stack]);
    expect(picks.pages().map((p) => p.id)).toEqual(["p2", "p1", "s1", "s2"]);
    picks.clear();
    expect(picks.size).toBe(0);
  });

  it("replaces the current span, so moving back toward its start unpicks rows", () => {
    const picks = createPicks();
    picks.span([p1, p2, p3]);
    picks.span([p1, p2]);
    expect(picks.pages().map((p) => p.id)).toEqual(["p1", "p2"]);
    picks.span([p1]);
    expect(picks.pages().map((p) => p.id)).toEqual(["p1"]);
  });

  it("keeps rows that were picked before the span began", () => {
    const picks = createPicks();
    picks.toggle(p3);
    picks.span([p1, p2, p3]);
    picks.span([p1]);
    expect(picks.pages().map((p) => p.id)).toEqual(["p3", "p1"]);
  });

  it("keeps an ended span when the next one starts", () => {
    const picks = createPicks();
    picks.span([p1, p2]);
    picks.endSpan();
    picks.span([p3]);
    expect(picks.pages().map((p) => p.id)).toEqual(["p1", "p2", "p3"]);
  });

  it("forgets the span on clear", () => {
    const picks = createPicks();
    picks.span([p1]);
    picks.clear();
    picks.toggle(p1);
    picks.span([p2]);
    expect(picks.pages().map((p) => p.id)).toEqual(["p1", "p2"]);
  });

  it("wraps the picked pages into one result for the actions menu", () => {
    const picks = createPicks();
    picks.span([p1, p2]);
    const bulk = picks.bulk();
    expect(bulk.id).toBe("bulk");
    expect(bulk.providerId).toBe("builtin:history");
    expect(bulk.title).toBe("2 pages");
    expect(bulk.bulk).toEqual([p1, p2]);
    expect(picks.bulk("tab").title).toBe("2 tabs");
  });
});
