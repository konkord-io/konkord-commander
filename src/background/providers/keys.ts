import { BUILTIN_PREFIXES, loadCommands } from "../../shared/commands";
import { rankByFields, splitTerms } from "../../shared/fuzzy";
import { KEYS_PROVIDER_ID, shortcutGroups, type KeyRow } from "../../shared/shortcut-list";
import type { Provider, ResultItem } from "../../shared/types";
import { CHROME_COMMANDS } from "../chrome-commands";
import { commandSymbol } from "../command-symbol";
import { IS_MAC } from "../../shared/platform";
import { loadSettings } from "../../shared/settings";
import { resultItem } from "./rows";

const KEYS_PREFIX = BUILTIN_PREFIXES[4];


interface Entry {
  id: string;
  group: string;
  row: KeyRow;
}

/**
 * Builds the rows of the shortcut list, one per shortcut, in the order of
 * their groups, with the Chrome shortcuts as Chrome reports them and the
 * shortcuts of your own commands.
 */
async function entries(): Promise<Entry[]> {
  const keys = new Map((await chrome.commands.getAll()).map((c) => [c.name, c.shortcut || undefined]));
  const groups = shortcutGroups({
    mac: IS_MAC,
    symbol: commandSymbol(),
    chromeKeys: { palette: keys.get(CHROME_COMMANDS.palette), tabs: keys.get(CHROME_COMMANDS.tabs), history: keys.get(CHROME_COMMANDS.history) },
    commands: await loadCommands(),
    paletteKeys: (await loadSettings()).paletteKeys,
  });
  return groups.flatMap((g) => g.rows.map((row, i) => ({ id: `${g.view}:${i}`, group: g.title, row })));
}

/**
 * Turns one shortcut into a palette row: what it does, a note when there
 * is one, and its keys drawn as key caps on the right.
 */
function keyRow(entry: Entry, positions?: number[][]): ResultItem {
  return resultItem(
    { id: entry.id, providerId: KEYS_PROVIDER_ID, title: entry.row.label, subtitle: entry.row.note ?? "", group: entry.group, lineIcon: "keyboard", keys: entry.row.keys },
    positions,
  );
}

/**
 * The built-in /keys command: every keyboard shortcut of the palette,
 * grouped by the view it works in. Typing filters by what a shortcut does
 * or by its keys, keeping the groups in their order.
 */
export const keysProvider: Provider = {
  id: KEYS_PROVIDER_ID,
  label: "Shortcuts",
  prefix: KEYS_PREFIX,
  placeholder: "Search shortcuts",
  emptyText: "No shortcut matches.",

  /**
   * Returns every shortcut, or those whose description, note or keys
   * match the typed words.
   */
  async search(query) {
    const all = await entries();
    const terms = splitTerms(query);
    if (terms.length === 0) return all.map((e) => keyRow(e));
    const ranked = rankByFields(all, terms, (e) => [
      { text: e.row.label, weight: 1 },
      { text: e.row.note ?? "", weight: 0.5 },
      { text: e.row.keys.join(" "), weight: 0.5 },
    ]);
    const found = new Map(ranked.map((r) => [r.item, r.positions]));
    return all.filter((e) => found.has(e)).map((e) => keyRow(e, found.get(e)));
  },

  /**
   * Does nothing: a shortcut row only tells you the keys.
   */
  async open() {},
};
