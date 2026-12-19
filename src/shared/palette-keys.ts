import { formatShortcut } from "./shortcut";

export const PALETTE_KEY_IDS = ["menu", "keys", "rows", "actions", "favorite"] as const;

export type PaletteKeyId = (typeof PALETTE_KEY_IDS)[number];

export type PaletteKeys = Record<PaletteKeyId, string>;

export interface Chord {
  alt: boolean;
  shift: boolean;
  key: string;
}

export const DEFAULT_PALETTE_KEYS: PaletteKeys = {
  menu: "Mod+B",
  keys: "Mod+I",
  rows: "Mod+U",
  actions: "Mod+K",
  favorite: "Mod+Shift+S",
};

export const PALETTE_KEY_LABELS: Record<PaletteKeyId, string> = {
  menu: "Gear menu",
  keys: "Keyboard shortcuts",
  rows: "Switch row style",
  actions: "Actions",
  favorite: "Add to favorites",
};

export const PALETTE_KEY_NOTES: Record<PaletteKeyId, string> = {
  menu: "Feedback, manual, changelog, row style, width and settings",
  keys: "The list of every shortcut",
  rows: "Title only, with description, with info",
  actions: "For the selected result or the picked pages",
  favorite: "Or remove from them",
};

const CHORD_RE = /^Mod\+(?:(Alt)\+)?(?:(Shift)\+)?([A-Z0-9])$/;

const TAKEN: Record<string, string> = {
  "Mod+N": "Chrome opens a new window with it",
  "Mod+P": "Chrome prints with it",
  "Mod+R": "Chrome reloads the page with it",
  "Mod+L": "Chrome jumps to the address bar with it",
  "Mod+F": "Chrome finds in the page with it",
  "Mod+T": "Chrome opens a new tab with it",
  "Mod+W": "Chrome closes the tab with it",
  "Mod+Q": "Chrome quits with it",
  "Mod+Shift+N": "Chrome opens an incognito window with it",
  "Mod+Shift+T": "Chrome reopens a closed tab with it",
  "Mod+Shift+W": "Chrome closes the window with it",
  "Mod+Shift+Q": "it can quit Chrome or log out",
  "Mod+H": "macOS hides Chrome with it",
  "Mod+M": "macOS minimizes the window with it",
  "Mod+A": "the search field selects all with it",
  "Mod+C": "the search field copies with it",
  "Mod+V": "the search field pastes with it",
  "Mod+X": "the search field cuts with it",
  "Mod+Z": "the search field undoes with it",
  "Mod+Y": "the search field redoes with it on Windows",
  "Mod+Shift+Z": "the search field redoes with it",
  "Mod+Shift+K": "it opens the palette",
  "Mod+Shift+E": "it opens /tabs",
  "Mod+Shift+Y": "it opens /history",
};

/**
 * Reads a stored palette shortcut such as "Mod+Shift+S" into its parts, or
 * returns null when it is not one: Mod (⌘ on a Mac, Ctrl elsewhere), then
 * optionally Alt and Shift, then one letter or digit.
 */
export function parseChord(value: unknown): Chord | null {
  const m = typeof value === "string" ? CHORD_RE.exec(value) : null;
  return m ? { alt: !!m[1], shift: !!m[2], key: m[3] } : null;
}

/**
 * Writes a chord back in the stored form, such as "Mod+Alt+B".
 */
export function chordText(chord: Chord): string {
  return ["Mod", chord.alt && "Alt", chord.shift && "Shift", chord.key].filter(Boolean).join("+");
}

/**
 * Formats a stored palette shortcut for display: Mac symbols in Apple's
 * order (⌥⇧⌘S) on a Mac, "Ctrl+Alt+Shift+S" elsewhere.
 */
export function formatChord(value: string, mac: boolean): string {
  return parseChord(value) ? formatShortcut(value.replace(/^Mod/, mac ? "Meta" : "Ctrl"), mac) : value;
}

/**
 * Fills in the palette shortcuts from what is stored: each valid stored
 * one, and the default for the rest.
 */
export function normalizePaletteKeys(raw: unknown): PaletteKeys {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(
    PALETTE_KEY_IDS.map((id) => {
      const chord = parseChord(r[id]);
      return [id, chord ? chordText(chord) : DEFAULT_PALETTE_KEYS[id]];
    }),
  ) as PaletteKeys;
}

/**
 * Turns a command shortcut as stored ("Meta+1", "Ctrl+Shift+G") into the
 * palette form, counting both ⌘ and Ctrl as Mod, so the two kinds can be
 * compared; null when it has neither.
 */
export function commandChord(shortcut: string): string | null {
  const parts = shortcut.split("+");
  const key = parts.pop() ?? "";
  if (!parts.includes("Meta") && !parts.includes("Ctrl")) return null;
  return chordText({ alt: parts.includes("Alt"), shift: parts.includes("Shift"), key: key.toUpperCase() });
}

/**
 * Explains why a palette shortcut cannot be used, or returns null when it
 * is free: Chrome, macOS or the search field need it, it opens the palette,
 * another palette shortcut has it, or one of your commands does. Synced
 * settings reach both Macs and PCs, so a key taken on either is refused.
 */
export function paletteKeyProblem(
  value: string,
  id: PaletteKeyId,
  keys: PaletteKeys,
  commandShortcuts: { name: string; shortcut: string }[],
): string | null {
  const chord = parseChord(value);
  if (!chord) return "Use ⌘ (Ctrl on Windows and Linux) with a letter or digit; Shift and ⌥ may be added.";
  const text = chordText(chord);
  if (TAKEN[text]) return `That key is taken: ${TAKEN[text]}.`;
  const other = PALETTE_KEY_IDS.find((o) => o !== id && keys[o] === text);
  if (other) return `That key is already ${PALETTE_KEY_LABELS[other]}.`;
  const command = commandShortcuts.find((c) => commandChord(c.shortcut) === text);
  if (command) return `That key already jumps to ${command.name}.`;
  return null;
}

/**
 * Explains why no shortcut may have a key, because Chrome, macOS or the
 * search field need it or it opens the palette ("Chrome opens a new tab
 * with it"), or returns null when nothing needs it. ⌘ and Ctrl count as
 * the same, since settings sync between Macs and PCs.
 */
export function reservedReason(shortcut: string): string | null {
  const chord = commandChord(shortcut);
  return chord ? (TAKEN[chord] ?? null) : null;
}

/**
 * Tells whether a command shortcut would take one of the palette's keys,
 * naming that key's action, or returns null when it does not.
 */
export function paletteKeyTaken(shortcut: string, keys: PaletteKeys): string | null {
  const text = commandChord(shortcut);
  const id = PALETTE_KEY_IDS.find((o) => keys[o] === text);
  return id ? PALETTE_KEY_LABELS[id] : null;
}
