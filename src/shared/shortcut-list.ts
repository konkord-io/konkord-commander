import { BUILTIN_ID } from "./commands";
import { SHORTCUTS_PAGE } from "./chrome-commands";
import { formatChord, type PaletteKeyId, type PaletteKeys } from "./palette-keys";
import { commandText } from "./query";
import { formatShortcut } from "./shortcut";

export const KEYS_PROVIDER_ID = BUILTIN_ID.keys;
export const KEY_VIEWS = ["stacks", "results", "everywhere", "commands", "actions", "forms"] as const;
export type KeyView = (typeof KEY_VIEWS)[number];

export const KEY_VIEW_TITLES: Record<KeyView, string> = {
  stacks: "Stacks and tab groups",
  results: "Results",
  everywhere: "Everywhere",
  commands: "Command list",
  actions: "Actions",
  forms: "Forms",
};

export interface KeyRow {
  label: string;
  keys: string[];
  note?: string;
}

export interface KeyGroup {
  view: KeyView;
  title: string;
  rows: KeyRow[];
}

export interface ShortcutListInput {
  mac: boolean;
  symbol: string;
  chromeKeys: { palette?: string; tabs?: string; history?: string };
  commands: { prefix: string; shortcut?: string }[];
  paletteKeys: PaletteKeys;
}

type Modifier = "mod" | "alt" | "shift";

/**
 * Writes a key combination the way the platform shows it, through
 * formatShortcut: ⌥⇧⌘ symbols on a Mac, Ctrl+Alt+Shift+ names elsewhere.
 */
function combo(mods: Modifier[], key: string, mac: boolean): string {
  const names = mods.map((m) => (m === "mod" ? (mac ? "Meta" : "Ctrl") : m === "alt" ? "Alt" : "Shift"));
  return formatShortcut([...names, key].join("+"), mac);
}

/**
 * Builds the row for one of the extension's Chrome shortcuts, noting when
 * none is set (Chrome lets you remove or change them).
 */
function chromeRow(label: string, key: string | undefined): KeyRow {
  return key ? { label, keys: [key] } : { label, keys: [], note: `No shortcut set. Add one at ${SHORTCUTS_PAGE}` };
}

/**
 * Lists every keyboard shortcut of the palette, grouped by the view it
 * works in, written for the platform and with the chosen command symbol.
 * The Chrome shortcuts are the ones Chrome reports, and each of your
 * commands with its own shortcut gets a row in the command list group.
 */
export function shortcutGroups(input: ShortcutListInput): KeyGroup[] {
  const { mac, symbol } = input;
  const k = (mods: Modifier[], key: string): string => combo(mods, key, mac);
  const own = (id: PaletteKeyId): string => formatChord(input.paletteKeys[id], mac);
  const picksIn = `In ${commandText(symbol, "history")}, ${commandText(symbol, "tabs")}, the bookmark search and bookmark folder commands`;
  const groups: Record<KeyView, KeyRow[]> = {
    stacks: [
      { label: "Open the selected stack", keys: ["→", "↵"], note: "→ with the cursor at the end of the search text" },
      { label: "Fold the stack you are in", keys: ["←"], note: "With the cursor at the start of the search text" },
      { label: "Open every stack", keys: [k(["alt"], "→")] },
      { label: "Fold every stack", keys: [k(["alt"], "←")] },
      { label: "Actions for the selected stack or tab group", keys: [own("actions")], note: "Open all, copy, rename, ungroup, close, remove and more" },
      { label: "Pick more pages, tabs or bookmarks", keys: [k(["shift"], "↑"), k(["shift"], "↓")], note: `${picksIn}; folders can be picked too` },
      { label: "Pick or unpick the selected row", keys: [k(["shift"], "→")], note: `${picksIn}; with the cursor at the end of the search text, like ${mac ? "⌘" : "Ctrl+"}click` },
      { label: "Actions for the picked rows", keys: [own("actions")], note: `${picksIn}; ↵ too, except in ${commandText(symbol, "history")}` },
      { label: "Clear the picked rows", keys: ["esc"], note: picksIn },
    ],
    results: [
      { label: "Move", keys: ["↑", "↓", "Ctrl+N", "Ctrl+P"] },
      { label: "Move a page at a time", keys: ["PgUp", "PgDn"] },
      { label: "Open", keys: ["↵"], note: "Where it opens follows Settings → Appearance → Open with ↵" },
      { label: "Open another way", keys: [k(["mod"], "↵"), k(["shift"], "↵")] },
      { label: "Open the selected folder, GitHub org or user, or a list such as Favorites", keys: ["↵", "→"], note: "→ with the cursor at the end of the search text" },
      { label: "Open the selected GitHub org or user on GitHub", keys: [k(["mod"], "↵")], note: "↵ and → show its repos" },
      { label: "Go to the selected bookmark's folder", keys: [k(["alt"], "→")], note: "With the cursor at the end of the search text" },
      { label: "Go up one folder or list", keys: ["⌫", "←"], note: "With nothing typed" },
      { label: "Actions for the selected folder", keys: [own("actions")], note: "Open all, new bookmark here, rename, delete" },
      { label: "Move the selected favorite up or down", keys: [k(["alt"], "↑"), k(["alt"], "↓")], note: "In All favorites, with nothing typed" },
      { label: "Run the first button of the welcome or update card", keys: [k(["alt"], "↵")], note: "While the card shows" },
      { label: "Dismiss the welcome or update card", keys: [k(["alt"], "⌫")], note: "While the card shows" },
      { label: "Clear the search, then leave the folders and lists, then close", keys: ["esc"], note: "Each press takes one step" },
      { label: "Actions", keys: [own("actions")] },
      { label: "Add to or remove from favorites", keys: [own("favorite")] },
      { label: "Switch row style", keys: [own("rows")] },
    ],
    everywhere: [
      chromeRow("Open or close the palette", input.chromeKeys.palette),
      chromeRow(`Open ${commandText(symbol, "tabs")}`, input.chromeKeys.tabs),
      chromeRow(`Open ${commandText(symbol, "history")}`, input.chromeKeys.history),
      { label: "Show these shortcuts", keys: [own("keys")] },
      { label: "Gear menu: row style, width and settings", keys: [own("menu")], note: "Change these keys in Settings → Keyboard" },
      { label: "Go back one step, or close the palette", keys: ["esc"] },
    ],
    commands: [
      { label: "List the commands", keys: [symbol] },
      { label: "Complete the selected command", keys: ["tab"] },
      { label: "Run the selected command", keys: ["↵"] },
      ...input.commands
        .filter((c) => c.shortcut)
        .map((c) => ({ label: `Jump to ${commandText(symbol, c.prefix)}`, keys: [formatShortcut(c.shortcut ?? "", mac)] })),
    ],
    actions: [
      { label: "Run the selected action", keys: ["↵"] },
      { label: "Yes, when an action asks first", keys: ["↵"], note: "Actions that can't easily be undone ask first, and so does opening more than 15 pages" },
      { label: "No, when an action asks first", keys: ["esc"] },
      { label: "Back to the results", keys: [own("actions"), "esc"] },
    ],
    forms: [
      { label: "Next field", keys: ["tab", "↵"] },
      { label: "Save", keys: [k(["mod"], "↵")] },
      { label: "Choose from a list", keys: ["↑", "↓"] },
      { label: "Back without saving", keys: ["esc"] },
    ],
  };
  return KEY_VIEWS.map((view) => ({ view, title: KEY_VIEW_TITLES[view], rows: groups[view] }));
}
