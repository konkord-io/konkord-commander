import { describe, expect, it } from "vitest";
import { DEFAULT_PALETTE_KEYS, commandChord, formatChord, normalizePaletteKeys, paletteKeyProblem, paletteKeyTaken, parseChord, reservedReason } from "./palette-keys";

describe("palette key format", () => {
  it("reads and formats chords for Mac and other systems", () => {
    expect(parseChord("Mod+Alt+Shift+B")).toEqual({ alt: true, shift: true, key: "B" });
    expect(parseChord("Ctrl+B")).toBeNull();
    expect(parseChord("Mod+;")).toBeNull();
    expect(formatChord("Mod+Shift+S", true)).toBe("⇧⌘S");
    expect(formatChord("Mod+Alt+Shift+S", true)).toBe("⌥⇧⌘S");
    expect(formatChord("Mod+Shift+S", false)).toBe("Ctrl+Shift+S");
  });

  it("fills in defaults for missing or broken stored keys", () => {
    expect(normalizePaletteKeys(undefined)).toEqual(DEFAULT_PALETTE_KEYS);
    expect(normalizePaletteKeys({ menu: "Mod+J", keys: "nonsense" })).toEqual({ ...DEFAULT_PALETTE_KEYS, menu: "Mod+J" });
  });

  it("compares command shortcuts with palette keys on any system", () => {
    expect(commandChord("Meta+1")).toBe("Mod+1");
    expect(commandChord("Ctrl+Shift+G")).toBe("Mod+Shift+G");
    expect(commandChord("Alt+G")).toBeNull();
    expect(paletteKeyTaken("Meta+B", DEFAULT_PALETTE_KEYS)).toBe("Gear menu");
    expect(paletteKeyTaken("Ctrl+Shift+S", DEFAULT_PALETTE_KEYS)).toBe("Add to favorites");
    expect(paletteKeyTaken("Meta+J", DEFAULT_PALETTE_KEYS)).toBeNull();
  });
});

describe("reservedReason", () => {
  it("names what needs a key, with ⌘ and Ctrl alike", () => {
    expect(reservedReason("Ctrl+N")).toMatch(/new window/);
    expect(reservedReason("Meta+Shift+T")).toMatch(/reopens/);
    expect(reservedReason("Meta+R")).toMatch(/reloads/);
    expect(reservedReason("Meta+Shift+K")).toMatch(/opens the palette/);
  });

  it("leaves free keys and the palette's own rebindable keys to other checks", () => {
    expect(reservedReason("Meta+1")).toBeNull();
    expect(reservedReason("Meta+G")).toBeNull();
    expect(reservedReason("Meta+K")).toBeNull();
    expect(reservedReason("Alt+G")).toBeNull();
  });
});

describe("paletteKeyProblem", () => {
  const commands = [{ name: "/gha", shortcut: "Meta+1" }];

  it("accepts a free key", () => {
    expect(paletteKeyProblem("Mod+J", "menu", DEFAULT_PALETTE_KEYS, commands)).toBeNull();
    expect(paletteKeyProblem("Mod+B", "menu", DEFAULT_PALETTE_KEYS, commands)).toBeNull();
  });

  it("refuses keys Chrome, macOS, text editing or the palette's openers need", () => {
    for (const key of ["Mod+T", "Mod+Shift+N", "Mod+H", "Mod+C", "Mod+Shift+Z", "Mod+Shift+K"]) {
      expect(paletteKeyProblem(key, "menu", DEFAULT_PALETTE_KEYS, commands)).toMatch(/taken/);
    }
  });

  it("refuses another palette key and a command's shortcut", () => {
    expect(paletteKeyProblem("Mod+K", "menu", DEFAULT_PALETTE_KEYS, commands)).toMatch(/already Actions/);
    expect(paletteKeyProblem("Mod+1", "menu", DEFAULT_PALETTE_KEYS, commands)).toMatch(/jumps to \/gha/);
  });

  it("keeps the defaults free of every refusal", () => {
    for (const [id, key] of Object.entries(DEFAULT_PALETTE_KEYS)) {
      expect(paletteKeyProblem(key, id as keyof typeof DEFAULT_PALETTE_KEYS, DEFAULT_PALETTE_KEYS, [])).toBeNull();
    }
  });
});
