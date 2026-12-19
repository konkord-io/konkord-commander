import { describe, expect, it } from "vitest";
import { keyMatches, layoutKeyLabel } from "./key-match";

const US = new Map([["KeyK", "k"], ["Slash", "/"], ["Period", "."], ["Minus", "-"]]);
const NORWEGIAN = new Map([["KeyK", "k"], ["Slash", "-"], ["Period", "."], ["Digit7", "7"]]);
const DVORAK = new Map([["KeyV", "k"], ["KeyK", "t"], ["BracketLeft", "/"], ["KeyE", "."]]);
const RUSSIAN = new Map([["KeyK", "л"], ["Slash", "."], ["Period", "ю"]]);
const K = { char: "k", code: "KeyK" };
const SLASH = { char: "/", code: "Slash" };

describe("keyMatches", () => {
  it("takes the key that types the character on any Latin layout", () => {
    expect(keyMatches({ key: "k", code: "KeyK" }, K, US)).toBe(true);
    expect(keyMatches({ key: "K", code: "KeyK" }, K, US)).toBe(true);
    expect(keyMatches({ key: "k", code: "KeyV" }, K, DVORAK)).toBe(true);
  });

  it("follows the layout's own key when Chrome reports another character", () => {
    expect(keyMatches({ key: "Unidentified", code: "KeyV" }, K, DVORAK)).toBe(true);
    expect(keyMatches({ key: "t", code: "KeyK" }, K, DVORAK)).toBe(false);
  });

  it("uses the US position on a layout without the character, when the key is not Latin", () => {
    expect(keyMatches({ key: "л", code: "KeyK" }, K, RUSSIAN)).toBe(true);
    expect(keyMatches({ key: "л", code: "KeyK" }, K, null)).toBe(true);
  });

  it("never takes a Latin key just because it sits where the character is on a US keyboard", () => {
    expect(keyMatches({ key: "-", code: "Slash" }, SLASH, NORWEGIAN)).toBe(false);
    expect(keyMatches({ key: "-", code: "Slash" }, SLASH, null)).toBe(false);
  });

  it("takes the layout's key for a symbol it has, wherever it is", () => {
    expect(keyMatches({ key: "/", code: "BracketLeft" }, SLASH, DVORAK)).toBe(true);
    expect(keyMatches({ key: ".", code: "Slash" }, { char: ".", code: "Period" }, RUSSIAN)).toBe(true);
  });
});

describe("layoutKeyLabel", () => {
  it("shows Shift+7 and Shift+, where the layout types / and ; that way", () => {
    expect(layoutKeyLabel("⌘/", NORWEGIAN)).toBe("⇧⌘7");
    expect(layoutKeyLabel("Ctrl+/", NORWEGIAN)).toBe("Ctrl+Shift+7");
    expect(layoutKeyLabel("⌘;", new Map([...NORWEGIAN, ["Comma", ","]]))).toBe("⇧⌘,");
  });

  it("keeps the label where the layout has the key, or is unknown", () => {
    expect(layoutKeyLabel("⌘/", US)).toBe("⌘/");
    expect(layoutKeyLabel("⌘/", null)).toBe("⌘/");
    expect(layoutKeyLabel("⌘K", NORWEGIAN)).toBe("⌘K");
    expect(layoutKeyLabel("⌘/", RUSSIAN)).toBe("⌘/");
  });
});
