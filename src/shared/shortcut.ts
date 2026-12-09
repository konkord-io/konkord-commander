export interface KeyLike {
  code: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

const MODIFIER_ORDER = ["Ctrl", "Alt", "Shift", "Meta"] as const;
const SHORTCUT_RE = /^(?:(?:Ctrl|Alt|Shift|Meta)\+)+(?:[A-Z]|[0-9])$/;

/**
 * Keys the palette or Chrome already uses, written as stored shortcuts.
 * Meta stands for ⌘ on Mac; the Ctrl forms cover Windows and Linux.
 * Includes the palette's own keys (⌘K, ⌃N, ⌃P), text editing in the search
 * field, browser keys a page cannot take over (new tab, close tab, …), and
 * the extension's own default Chrome shortcuts (⌘⇧K, ⌘⇧E, ⌘⇧Y) and ⌘⇧S,
 * which marks a favorite in the palette.
 */
const RESERVED_KEYS = ["K", "A", "C", "V", "X", "Z", "T", "W", "N", "Q", "R", "L", "F"];
const RESERVED_SHIFT_KEYS = ["Z", "T", "W", "N", "K", "E", "Y", "S"];
const RESERVED = new Set([
  "Ctrl+P",
  ...["Meta", "Ctrl"].flatMap((mod) => [
    ...RESERVED_KEYS.map((k) => `${mod}+${k}`),
    ...RESERVED_SHIFT_KEYS.map((k) => normalizeShortcut(`${mod}+Shift+${k}`)),
  ]),
]);

/**
 * Puts a shortcut's modifiers in a fixed order (Ctrl, Alt, Shift, Meta) so
 * the same keys always give the same text, whatever order they were typed.
 */
export function normalizeShortcut(shortcut: string): string {
  const parts = shortcut.split("+");
  const key = parts.pop() ?? "";
  const mods = MODIFIER_ORDER.filter((m) => parts.includes(m));
  return [...mods, key.toUpperCase()].join("+");
}

/**
 * Tells whether a stored value is a usable shortcut: at least one modifier
 * plus one letter or digit.
 */
export function isShortcut(value: unknown): value is string {
  return typeof value === "string" && SHORTCUT_RE.test(value) && /(Ctrl|Alt|Meta)\+/.test(value);
}

/**
 * Turns a key press into a stored shortcut such as "Meta+1" or
 * "Ctrl+Alt+G", or null when it is not one (a bare key, Shift alone, or a
 * key other than a letter or digit). Uses the physical key so ⌥ on a Mac,
 * which changes the typed character, still records the letter.
 */
export function shortcutFromEvent(e: KeyLike): string | null {
  const m = /^(?:Key([A-Z])|Digit([0-9]))$/.exec(e.code);
  if (!m) return null;
  if (!e.metaKey && !e.ctrlKey && !e.altKey) return null;
  const mods = [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Meta"].filter(Boolean);
  return [...mods, m[1] ?? m[2]].join("+");
}

/**
 * Explains why a shortcut cannot be used because the palette or Chrome
 * already needs it, or returns null when it is free.
 */
export function reservedReason(shortcut: string): string | null {
  return RESERVED.has(normalizeShortcut(shortcut)) ? "is already used by the palette or by Chrome" : null;
}

/**
 * Formats a shortcut for display: Mac symbols (⌃⌥⇧⌘1) on a Mac, and
 * "Ctrl+Alt+1" elsewhere, where Meta shows as "Win".
 */
export function formatShortcut(shortcut: string, mac: boolean): string {
  const parts = normalizeShortcut(shortcut).split("+");
  const key = parts.pop() ?? "";
  if (mac) {
    const sym: Record<string, string> = { Ctrl: "⌃", Alt: "⌥", Shift: "⇧", Meta: "⌘" };
    return parts.map((p) => sym[p]).join("") + key;
  }
  return [...parts.map((p) => (p === "Meta" ? "Win" : p)), key].join("+");
}
