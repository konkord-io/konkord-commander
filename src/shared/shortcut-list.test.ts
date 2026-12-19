import { describe, expect, it } from "vitest";
import { DEFAULT_PALETTE_KEYS } from "./palette-keys";
import { KEY_VIEWS, shortcutGroups } from "./shortcut-list";

const base = { symbol: "/", chromeKeys: { palette: "⇧⌘K", tabs: "⇧⌘E" }, commands: [{ prefix: "gha", shortcut: "Meta+1" }, { prefix: "w" }], paletteKeys: DEFAULT_PALETTE_KEYS };

/**
 * Finds the keys of the row with the given label in any group.
 */
function keysOf(groups: ReturnType<typeof shortcutGroups>, label: string): string[] | undefined {
  return groups.flatMap((g) => g.rows).find((r) => r.label === label)?.keys;
}

describe("shortcutGroups", () => {
  it("lists one group per view, in order", () => {
    expect(shortcutGroups({ ...base, mac: true }).map((g) => g.view)).toEqual([...KEY_VIEWS]);
  });

  it("writes keys with Mac symbols or with names elsewhere", () => {
    expect(keysOf(shortcutGroups({ ...base, mac: true }), "Open every stack")).toEqual(["⌥→"]);
    expect(keysOf(shortcutGroups({ ...base, mac: false }), "Open every stack")).toEqual(["Alt+→"]);
    expect(keysOf(shortcutGroups({ ...base, mac: true }), "Go to the selected bookmark's folder")).toEqual(["⌥→"]);
    expect(keysOf(shortcutGroups({ ...base, mac: false }), "Go to the selected bookmark's folder")).toEqual(["Alt+→"]);
    expect(keysOf(shortcutGroups({ ...base, mac: true }), "Move the selected favorite up or down")).toEqual(["⌥↑", "⌥↓"]);
    expect(keysOf(shortcutGroups({ ...base, mac: false }), "Move the selected favorite up or down")).toEqual(["Alt+↑", "Alt+↓"]);
    expect(keysOf(shortcutGroups({ ...base, mac: true }), "Add to or remove from favorites")).toEqual(["⇧⌘S"]);
    expect(keysOf(shortcutGroups({ ...base, mac: false }), "Add to or remove from favorites")).toEqual(["Ctrl+Shift+S"]);
  });

  it("uses the chosen command symbol and Chrome's shortcuts, noting a missing one", () => {
    const groups = shortcutGroups({ ...base, mac: true, symbol: ">" });
    expect(keysOf(groups, "Open >tabs")).toEqual(["⇧⌘E"]);
    const history = groups.flatMap((g) => g.rows).find((r) => r.label === "Open >history");
    expect(history?.keys).toEqual([]);
    expect(history?.note).toMatch(/No shortcut set/);
  });

  it("says picking works in /history, /tabs and the bookmark searches, where ↵ also shows the actions", () => {
    const rows = shortcutGroups({ ...base, mac: true, symbol: ">" }).flatMap((g) => g.rows);
    const where = "In >history, >tabs, the bookmark search and bookmark folder commands";
    expect(rows.find((r) => r.label === "Pick more pages, tabs or bookmarks")?.note).toBe(`${where}; folders can be picked too`);
    expect(rows.find((r) => r.label === "Actions for the picked rows")?.note).toBe(`${where}; ↵ too, except in >history`);
    expect(rows.find((r) => r.label === "Clear the picked rows")?.note).toBe(where);
  });

  it("adds a row for each of your commands that has a shortcut", () => {
    const commands = shortcutGroups({ ...base, mac: true }).find((g) => g.view === "commands");
    expect(commands?.rows.find((r) => r.label === "Jump to /gha")?.keys).toEqual(["⌘1"]);
    expect(commands?.rows.some((r) => r.label === "Jump to /w")).toBe(false);
  });

  it("shows the palette keys as set in Settings", () => {
    const groups = shortcutGroups({ ...base, mac: true, paletteKeys: { ...DEFAULT_PALETTE_KEYS, menu: "Mod+Alt+J" } });
    expect(keysOf(groups, "Gear menu: row style, width and settings")).toEqual(["⌥⌘J"]);
    expect(keysOf(groups, "Show these shortcuts")).toEqual(["⌘I"]);
    expect(keysOf(groups, "Switch row style")).toEqual(["⌘U"]);
  });
});
