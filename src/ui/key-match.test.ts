import { describe, expect, it } from "vitest";
import { chordMatches, keyMatches } from "./key-match";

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

const QWERTZ = new Map([["KeyY", "z"], ["KeyZ", "y"], ["KeyB", "b"], ["KeyI", "i"], ["KeyU", "u"], ["KeyK", "k"], ["KeyS", "s"], ["Comma", ","], ["Digit7", "7"]]);
const AZERTY = new Map([["KeyQ", "a"], ["KeyA", "q"], ["KeyW", "z"], ["KeyZ", "w"], ["Semicolon", "m"], ["KeyM", ","], ["KeyB", "b"], ["KeyI", "i"], ["KeyU", "u"], ["KeyK", "k"], ["KeyS", "s"]]);
const DVORAK_LETTERS = new Map([["KeyN", "b"], ["KeyC", "i"], ["KeyF", "u"], ["KeyV", "k"], ["Semicolon", "s"], ["KeyB", "x"], ["KeyG", "i2"]]);
const GREEK = new Map([["KeyB", "β"], ["KeyI", "ι"], ["KeyU", "θ"], ["KeyK", "κ"], ["KeyS", "σ"]]);

/**
 * Builds a key press with ⌘ (or Ctrl) held, for chordMatches.
 */
function press(key: string, code: string, extra: Partial<KeyboardEventInit> = {}, mac = true): KeyboardEvent {
  return { key, code, metaKey: mac, ctrlKey: !mac, altKey: false, shiftKey: false, ...extra } as KeyboardEvent;
}

describe("chordMatches on European and other layouts", () => {
  it("finds each default letter wherever the layout puts it", () => {
    expect(chordMatches(press("b", "KeyB"), "Mod+B", true, US)).toBe(true);
    expect(chordMatches(press("z", "KeyY"), "Mod+Z", true, QWERTZ)).toBe(true);
    expect(chordMatches(press("y", "KeyZ"), "Mod+Z", true, QWERTZ)).toBe(false);
    expect(chordMatches(press("a", "KeyQ"), "Mod+A", true, AZERTY)).toBe(true);
    expect(chordMatches(press("m", "Semicolon"), "Mod+M", true, AZERTY)).toBe(true);
    expect(chordMatches(press("b", "KeyN"), "Mod+B", true, DVORAK_LETTERS)).toBe(true);
    expect(chordMatches(press("x", "KeyB"), "Mod+B", true, DVORAK_LETTERS)).toBe(false);
  });

  it("uses the US position on non-Latin layouts", () => {
    expect(chordMatches(press("β", "KeyB"), "Mod+B", true, GREEK)).toBe(true);
    expect(chordMatches(press("л", "KeyK"), "Mod+K", true, RUSSIAN)).toBe(true);
  });

  it("still finds the key when Chrome reports another character with ⌘ or ⌥ held", () => {
    expect(chordMatches(press("Unidentified", "KeyN"), "Mod+B", true, DVORAK_LETTERS)).toBe(true);
    expect(chordMatches(press("∫", "KeyB", { altKey: true }), "Mod+Alt+B", true, US)).toBe(true);
    expect(chordMatches(press("∫", "KeyB", { altKey: true }), "Mod+Alt+B", true, null)).toBe(true);
  });

  it("needs exactly the modifiers the shortcut names", () => {
    expect(chordMatches(press("S", "KeyS", { shiftKey: true }), "Mod+Shift+S", true, US)).toBe(true);
    expect(chordMatches(press("s", "KeyS"), "Mod+Shift+S", true, US)).toBe(false);
    expect(chordMatches(press("b", "KeyB", { shiftKey: true }), "Mod+B", true, US)).toBe(false);
    expect(chordMatches(press("b", "KeyB", {}, false), "Mod+B", false, US)).toBe(true);
    expect(chordMatches(press("b", "KeyB", {}, false), "Mod+B", true, US)).toBe(false);
  });

  it("matches digits by the digit row, also on AZERTY", () => {
    expect(chordMatches(press("1", "Digit1"), "Mod+1", true, US)).toBe(true);
    expect(chordMatches(press("&", "Digit1"), "Mod+1", true, AZERTY)).toBe(true);
  });
});
