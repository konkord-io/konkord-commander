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
