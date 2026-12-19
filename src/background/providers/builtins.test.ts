import { describe, expect, it } from "vitest";
import { dayLabel, historyProvider } from "./history";
import type { OpenContext, ResultItem } from "../../shared/types";
import { labelWindows } from "./tabs";
import { matchSettings, settingsProvider } from "./settings";

/**
 * Builds a minimal tab with an id, window and last-used time.
 */
const tab = (id: number, windowId: number, lastAccessed: number) => ({ id, windowId, lastAccessed }) as chrome.tabs.Tab;

describe("labelWindows", () => {
  it("puts the current window first and numbers the rest by latest use", () => {
    const tabs = [tab(1, 10, 100), tab(2, 20, 500), tab(3, 30, 300), tab(4, 10, 50)];
    const labels = [...labelWindows(tabs, 10).values()].map((w) => w.label);
    expect(labels).toEqual(["This window", "Window 2", "Window 3"]);
    expect(labelWindows(tabs, 10).get(20)?.label).toBe("Window 2");
  });
});

describe("dayLabel", () => {
  const now = new Date(2026, 11, 9, 15, 0).getTime();

  it("names today and yesterday", () => {
    expect(dayLabel(new Date(2026, 11, 9, 0, 5).getTime(), now)).toBe("Today");
    expect(dayLabel(new Date(2026, 11, 8, 23, 59).getTime(), now)).toBe("Yesterday");
  });

  it("uses a date further back", () => {
    expect(dayLabel(new Date(2026, 11, 1, 12).getTime(), now)).not.toMatch(/Today|Yesterday/);
  });

  it("writes out the weekday and month in full", () => {
    const expected = new Date(2026, 11, 1, 12).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
    expect(dayLabel(new Date(2026, 11, 1, 12).getTime(), now)).toBe(expected);
    expect(new Date(2026, 11, 1).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })).toBe("Tuesday 1 December");
  });
});

describe("/settings", () => {
  it("finds single settings by name first, and by where they live or their note", () => {
    expect(matchSettings(["glow"], "/")[0].entry.label).toBe("Glow");
    expect(matchSettings(["solid"], "/").map((m) => m.entry.label)).toContain("Transparency");
    expect(matchSettings(["favorites"], "/")[0].entry.label).toBe("Favorites");
  });

  it("lists settings under Settings and matching pages under Pages", async () => {
    const rows = (await settingsProvider.search("glow", 50, {})) as { title: string; subtitle: string; group?: string }[];
    expect(rows[0]).toMatchObject({ title: "Glow", subtitle: "Appearance › More appearance", group: "Settings" });
    const pages = (await settingsProvider.search("palette", 50, {})) as { title: string; group?: string }[];
    expect(pages.filter((r) => r.group === "Pages").map((r) => r.title)).toEqual(["Palette"]);
  });

  it("lists the pages with nothing typed", async () => {
    const rows = (await settingsProvider.search("", 50, {})) as { title: string }[];
    expect(rows.map((r) => r.title)).toEqual(["Appearance", "Palette", "Commands", "Keyboard", "Export/Import", "History"]);
  });
});

describe("history bulk actions", () => {
  it("asks inside the menu before removing the picked pages", async () => {
    const items = [{ id: "https://acme.test/a" }, { id: "https://acme.test/b" }] as ResultItem[];
    const [remove] = await historyProvider.bulkActions!(items, {} as OpenContext);
    expect(remove).toMatchObject({ kind: "run", label: "Remove 2 pages from history", ask: "Remove 2 pages from history? This can't be undone.", danger: true });
  });
});
