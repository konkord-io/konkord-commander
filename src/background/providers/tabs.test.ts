import { describe, expect, it } from "vitest";
import { favoritePlace, tabsByPage } from "./tabs";
import { tabIdOf } from "./tab-ids";

const NOW = 1_800_000_000_000;
const tab = (over: Partial<chrome.tabs.Tab> = {}) => ({ id: 7, index: 2, lastAccessed: NOW - 2 * 60_000, pinned: false, audible: false, ...over });

describe("favoritePlace", () => {
  it("names the window and when the tab was last used, like Recents", () => {
    expect(favoritePlace(tab(), { window: "This window", currentTabId: 1 }, NOW)).toBe("This window · 2 min ago");
  });

  it("adds the tab group and the place in the tab bar for one of several tabs", () => {
    expect(favoritePlace(tab({ index: 0, lastAccessed: NOW - 3_600_000 }), { window: "Window 2", group: "Launch", currentTabId: 1, withPlace: true }, NOW)).toBe(
      "Window 2 · Group Launch · Tab 1 · 1 h ago",
    );
  });

  it("says Current tab instead of a time for the tab you are on, and keeps other flags", () => {
    expect(favoritePlace(tab({ id: 1, pinned: true }), { window: "This window", currentTabId: 1 }, NOW)).toBe("This window · Current tab · Pinned");
  });

  it("leaves out the time when Chrome does not know it", () => {
    expect(favoritePlace(tab({ lastAccessed: undefined }), { window: "This window", currentTabId: 1, withPlace: true }, NOW)).toBe("This window · Tab 3");
  });
});

describe("tabsByPage", () => {
  it("puts tabs of the same page together, last used first, pages in order of their first tab", () => {
    const a1 = { url: "https://a.test/", lastAccessed: 1 };
    const b = { url: "https://b.test/", lastAccessed: 5 };
    const a2 = { url: "https://a.test/", lastAccessed: 9 };
    expect(tabsByPage([a1, b, a2])).toEqual([[a2, a1], [b]]);
  });
});

describe("tabIdOf", () => {
  it("reads a tab's own id and the last used tab of a favorite page row", () => {
    expect(tabIdOf({ id: "42" })).toBe(42);
    expect(tabIdOf({ id: "favpage:42" })).toBe(42);
  });
});
