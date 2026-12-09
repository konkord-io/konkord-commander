import { describe, expect, it } from "vitest";
import { validateCommand, type CommandConfig } from "../../shared/commands";
import { dayLabel } from "./history";
import { labelWindows } from "./tabs";

/**
 * Builds a minimal tab with an id, window and last-used time.
 */
const tab = (id: number, windowId: number, lastAccessed: number) => ({ id, windowId, lastAccessed }) as chrome.tabs.Tab;

describe("labelWindows", () => {
  it("puts the current window first and numbers the rest by latest use", () => {
    const tabs = [tab(1, 10, 100), tab(2, 20, 500), tab(3, 30, 300), tab(4, 10, 50)];
    const labels = [...labelWindows(tabs, 10).values()].map((w) => w.label);
    expect(labels).toEqual(["This window · 2 tabs", "Window 2 · 1 tab", "Window 3 · 1 tab"]);
    expect(labelWindows(tabs, 10).get(20)?.label).toBe("Window 2 · 1 tab");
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
});

describe("built-in prefixes", () => {
  it("cannot be used by configured commands", () => {
    const cmd: CommandConfig = { id: "c1", prefix: "tabs", label: "Mine", type: "bookmarks", bookmarks: { folderIds: ["1"] } };
    expect(validateCommand(cmd, [])).toMatch(/built into/);
    expect(validateCommand({ ...cmd, prefix: "history" }, [])).toMatch(/built into/);
  });
});
