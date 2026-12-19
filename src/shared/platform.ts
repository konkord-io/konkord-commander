/**
 * True on Apple platforms. Kept in one place so every shortcut hint and key
 * check agrees; it only needs `navigator`, which the service worker also
 * has.
 */
export const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/**
 * The label of the primary modifier in key hints: "⌘" on Apple platforms,
 * "Ctrl+" elsewhere.
 */
export const MOD_LABEL = IS_MAC ? "⌘" : "Ctrl+";

/**
 * Tells whether a key event holds the primary modifier, ⌘ on a Mac and
 * Ctrl elsewhere. Strict, the default, also requires the other one to be
 * up, so ⌃ on a Mac or the Windows key on a PC does not count.
 */
export function isPrimaryMod(e: Pick<KeyboardEvent, "metaKey" | "ctrlKey">, strict = true, mac = IS_MAC): boolean {
  const primary = mac ? e.metaKey : e.ctrlKey;
  const other = mac ? e.ctrlKey : e.metaKey;
  return primary && (!strict || !other);
}

/**
 * The key hint for saving a form, ⌘↵ on a Mac and Ctrl+↵ elsewhere.
 */
export const SAVE_KEY = `${MOD_LABEL}↵`;

/**
 * Tells whether a key event is the chord that saves a form: ⌘↵ on a Mac,
 * Ctrl+↵ elsewhere, without ⌥.
 */
export function isSaveChord(e: KeyboardEvent): boolean {
  return e.key === "Enter" && isPrimaryMod(e, false) && !e.altKey;
}
