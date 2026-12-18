export interface ChordKey {
  char: string;
  code: string;
}

export type LayoutMap = ReadonlyMap<string, string> | null;

interface KeyboardWithLayout {
  getLayoutMap(): Promise<ReadonlyMap<string, string>>;
}

let layout: LayoutMap = null;

/**
 * Reads which physical key types which character on the current keyboard
 * layout, with Chrome's Keyboard Map API, so shortcuts can be matched on
 * any layout. Pages without the API (such as plain-http sites) keep the
 * fallback rules. Called each time the palette opens, so a layout switch
 * is picked up.
 */
export function loadKeyboardLayout(): void {
  const keyboard = (navigator as Navigator & { keyboard?: KeyboardWithLayout }).keyboard;
  keyboard?.getLayoutMap().then(
    (map) => {
      layout = new Map(map);
    },
    () => {},
  );
}

/**
 * Tells whether a key is a printable ASCII character, as typed on Latin
 * layouts.
 */
function isAscii(key: string): boolean {
  return /^[\x20-\x7e]$/.test(key);
}

/**
 * Tells whether a key press is the key of a shortcut, on any keyboard
 * layout: the key typed the shortcut's character; or the layout has a key
 * that types that character and this is it (Chrome may report another
 * character while ⌘ is held); or, when the layout has no such key, such as
 * a Cyrillic or Greek layout for a letter, the key sits where the
 * character is on a US keyboard and types a non-Latin character. A Latin
 * key in the US position (such as "-" on a Norwegian keyboard, where "/"
 * is) is never taken, so it keeps its own meaning.
 */
export function keyMatches(e: { key: string; code: string }, want: ChordKey, map: LayoutMap = layout): boolean {
  if (e.key.toLowerCase() === want.char) return true;
  if (map) {
    for (const [code, char] of map) {
      if (char.toLowerCase() === want.char) return e.code === code;
    }
  }
  return !isAscii(e.key) && e.code === want.code;
}
