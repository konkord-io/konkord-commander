import { describe, expect, it } from "vitest";
import { appearanceDefaults, DEFAULT_SETTINGS, nextRowLayout, normalizeSettings, resolveOpenMode, shownLimit } from "./settings";

describe("normalizeSettings", () => {
  it("returns the defaults for nothing stored", () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
  });

  it("opens in a new tab by default", () => {
    expect(DEFAULT_SETTINGS.openMode).toBe("newTab");
  });

  it("keeps valid values", () => {
    const s = { theme: "dark", accent: "nordic", density: "compact", headerAlign: "center", width: "wide", showUrl: false, showFolder: false, openMode: "current", blurPage: false, dimPage: 30, glow: 80, transparency: 40, historyExcludes: ["pull/"], historySort: "recent", historyStacks: [{ name: "PRs", pattern: "pull/", match: "prefix" }], historyStackMode: "several", historyAutostack: true, historyAutostackMin: 8, historyAutostackSkip: ["wiki.acme.test"], commandPrefix: ">", paletteKeys: { menu: "Mod+J", keys: "Mod+I", rows: "Mod+Alt+U", actions: "Mod+K", favorite: "Mod+Shift+S" }, favoritesShown: "all", recentsShown: "off", recentTabs: false };
    expect(normalizeSettings(s)).toEqual(s);
  });

  it("keeps Dim page a whole percentage within range", () => {
    expect(normalizeSettings({ dimPage: 140 }).dimPage).toBe(90);
    expect(normalizeSettings({ dimPage: -5 }).dimPage).toBe(0);
    expect(normalizeSettings({ dimPage: 42.6 }).dimPage).toBe(43);
    expect(normalizeSettings({ dimPage: "dark" }).dimPage).toBe(70);
    expect(normalizeSettings({ glow: 140 }).glow).toBe(100);
    expect(normalizeSettings({ glow: "bright" }).glow).toBe(30);
  });

  it("keeps Transparency within 0–60%, 15% by default", () => {
    expect(normalizeSettings({ transparency: 95 }).transparency).toBe(60);
    expect(normalizeSettings({}).transparency).toBe(15);
  });

  it("shows 5 favorites and 5 recents before you type by default, and keeps only the offered counts", () => {
    expect(DEFAULT_SETTINGS.favoritesShown).toBe("5");
    expect(DEFAULT_SETTINGS.recentsShown).toBe("5");
    expect(normalizeSettings({ favoritesShown: "10", recentsShown: "3" })).toMatchObject({ favoritesShown: "10", recentsShown: "3" });
    expect(normalizeSettings({ favoritesShown: 10, recentsShown: "20" })).toMatchObject({ favoritesShown: "5", recentsShown: "5" });
    expect(normalizeSettings({ favoritesShown: "Off" }).favoritesShown).toBe("5");
  });

  it("notes recent tabs by default and keeps only a real on/off value", () => {
    expect(DEFAULT_SETTINGS.recentTabs).toBe(true);
    expect(normalizeSettings({ recentTabs: false }).recentTabs).toBe(false);
    expect(normalizeSettings({ recentTabs: "no" }).recentTabs).toBe(true);
  });

  it("turns a shown count into a row limit", () => {
    expect(shownLimit("off")).toBe(0);
    expect(shownLimit("3")).toBe(3);
    expect(shownLimit("10")).toBe(10);
    expect(shownLimit("all")).toBe(Infinity);
  });

  it("keeps only the offered command symbols, / by default", () => {
    expect(normalizeSettings({ commandPrefix: "!" }).commandPrefix).toBe("!");
    expect(normalizeSettings({ commandPrefix: "#" }).commandPrefix).toBe("/");
    expect(normalizeSettings({}).commandPrefix).toBe("/");
  });

  it("moves accents saved before colour pairs to the closest pair", () => {
    const moves: Record<string, string> = {
      konkord: "konkord",
      blue: "ocean",
      purple: "dusk",
      pink: "dusk",
      orange: "wine",
      green: "forest",
      graphite: "graphite",
    };
    for (const [saved, pair] of Object.entries(moves)) {
      expect(normalizeSettings({ accent: saved }).accent).toBe(pair);
    }
  });

  it("keeps every accent pair as it is", () => {
    for (const pair of ["graphite", "konkord", "ocean", "forest", "dusk", "wine", "nordic"]) {
      expect(normalizeSettings({ accent: pair }).accent).toBe(pair);
    }
  });

  it("uses Graphite when the accent is missing or unknown", () => {
    expect(DEFAULT_SETTINGS.accent).toBe("graphite");
    expect(normalizeSettings({}).accent).toBe("graphite");
    expect(normalizeSettings({ accent: "teal" }).accent).toBe("graphite");
    expect(normalizeSettings({ accent: "constructor" }).accent).toBe("graphite");
    expect(normalizeSettings({ accent: 3 }).accent).toBe("graphite");
  });

  it("turns the old Graphite theme into Dark and keeps the three themes", () => {
    expect(normalizeSettings({ theme: "graphite" }).theme).toBe("dark");
    expect(normalizeSettings({ theme: "light" }).theme).toBe("light");
    expect(normalizeSettings({ theme: "dark" }).theme).toBe("dark");
    expect(normalizeSettings({ theme: "system" }).theme).toBe("system");
    expect(normalizeSettings({}).theme).toBe("system");
  });

  it("replaces invalid or missing fields with defaults", () => {
    expect(normalizeSettings({ theme: "neon", accent: 3, showUrl: "no", openMode: "popup" })).toEqual(DEFAULT_SETTINGS);
  });
});

describe("nextRowLayout", () => {
  it("cycles title only, description, description and info, info", () => {
    let state = { showUrl: false, showFolder: false };
    const labels: string[] = [];
    for (let i = 0; i < 4; i++) {
      const { change, label } = nextRowLayout(state);
      labels.push(label);
      state = change;
    }
    expect(labels).toEqual(["Title and description", "Title, description and info", "Title and info", "Title only"]);
    expect(state).toEqual({ showUrl: false, showFolder: false });
  });

  it("skips the styles that look the same in a list with no info, such as inside a folder", () => {
    const shown = { details: true, info: false };
    expect(nextRowLayout({ showUrl: false, showFolder: true }, shown)).toEqual({ change: { showUrl: true, showFolder: false }, label: "Title and description" });
    expect(nextRowLayout({ showUrl: true, showFolder: false }, shown)).toEqual({ change: { showUrl: false, showFolder: true }, label: "Title and info" });
  });

  it("skips the styles that look the same in a list with no description line", () => {
    const shown = { details: false, info: true };
    expect(nextRowLayout({ showUrl: false, showFolder: true }, shown).label).toBe("Title only");
    expect(nextRowLayout({ showUrl: false, showFolder: false }, shown).label).toBe("Title, description and info");
  });

  it("just steps on when nothing in the list would change", () => {
    expect(nextRowLayout({ showUrl: false, showFolder: false }, { details: false, info: false }).label).toBe("Title and description");
  });
});

describe("appearanceDefaults", () => {
  it("covers the look of the palette but not the Results settings", () => {
    const d = appearanceDefaults();
    expect(d).toMatchObject({ theme: "system", accent: "graphite", blurPage: true, dimPage: 70, glow: 30, transparency: 15 });
    expect(d).not.toHaveProperty("openMode");
    expect(d).not.toHaveProperty("showUrl");
  });
});

describe("resolveOpenMode", () => {
  const none = { primary: false, shift: false };
  const primary = { primary: true, shift: false };
  const shift = { primary: false, shift: true };

  it("uses the setting for plain enter", () => {
    expect(resolveOpenMode("newTab", none)).toBe("newTab");
    expect(resolveOpenMode("current", none)).toBe("current");
    expect(resolveOpenMode("newWindow", none)).toBe("newWindow");
  });

  it("swaps between same tab and new tab with the primary modifier", () => {
    expect(resolveOpenMode("newTab", primary)).toBe("current");
    expect(resolveOpenMode("current", primary)).toBe("newTab");
    expect(resolveOpenMode("newWindow", primary)).toBe("newTab");
  });

  it("opens a new window with shift, or the same tab when enter already opens a window", () => {
    expect(resolveOpenMode("newTab", shift)).toBe("newWindow");
    expect(resolveOpenMode("current", shift)).toBe("newWindow");
    expect(resolveOpenMode("newWindow", shift)).toBe("current");
  });
});
