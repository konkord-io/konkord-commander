import { describe, expect, it } from "vitest";
import { formatShortcut, isShortcut, normalizeShortcut, reservedReason, shortcutFromEvent } from "./shortcut";

/**
 * Builds a key event with the given key code and modifiers.
 */
const key = (code: string, mods: Partial<Record<"metaKey" | "ctrlKey" | "altKey" | "shiftKey", boolean>> = {}) => ({
  code,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
});

describe("shortcutFromEvent", () => {
  it("records modifier plus letter or digit", () => {
    expect(shortcutFromEvent(key("Digit1", { metaKey: true }))).toBe("Meta+1");
    expect(shortcutFromEvent(key("KeyG", { altKey: true, ctrlKey: true, shiftKey: true }))).toBe("Ctrl+Alt+Shift+G");
  });

  it("ignores bare keys, Shift alone and other keys", () => {
    expect(shortcutFromEvent(key("KeyG"))).toBeNull();
    expect(shortcutFromEvent(key("KeyG", { shiftKey: true }))).toBeNull();
    expect(shortcutFromEvent(key("Enter", { metaKey: true }))).toBeNull();
    expect(shortcutFromEvent(key("MetaLeft", { metaKey: true }))).toBeNull();
  });
});

describe("shortcut helpers", () => {
  it("normalizes modifier order", () => {
    expect(normalizeShortcut("Meta+Shift+g")).toBe("Shift+Meta+G");
  });

  it("validates stored values", () => {
    expect(isShortcut("Meta+1")).toBe(true);
    expect(isShortcut("Shift+1")).toBe(false);
    expect(isShortcut("1")).toBe(false);
    expect(isShortcut(42)).toBe(false);
  });

  it("refuses keys the palette or Chrome needs", () => {
    expect(reservedReason("Meta+K")).not.toBeNull();
    expect(reservedReason("Ctrl+N")).not.toBeNull();
    expect(reservedReason("Meta+Shift+T")).not.toBeNull();
    expect(reservedReason("Meta+1")).toBeNull();
    expect(reservedReason("Meta+G")).toBeNull();
  });

  it("formats for Mac and other systems", () => {
    expect(formatShortcut("Ctrl+Alt+Shift+Meta+1", true)).toBe("⌃⌥⇧⌘1");
    expect(formatShortcut("Ctrl+Alt+1", false)).toBe("Ctrl+Alt+1");
    expect(formatShortcut("Meta+G", false)).toBe("Win+G");
  });
});
