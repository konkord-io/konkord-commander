import { BUILTIN_PREFIXES } from "../../shared/commands";
import { rankByFields, splitTerms } from "../../shared/fuzzy";
import { isSettingsTab, SETTINGS_TABS, tabNote } from "../../shared/settings-tabs";
import { commandSymbol } from "../command-symbol";
import type { Provider, ResultItem } from "../../shared/types";
import { openOptionsPage } from "../options-page";
import { resultItem } from "./rows";

const SETTINGS_PROVIDER_ID = "builtin:settings";
const SETTINGS_PREFIX = BUILTIN_PREFIXES[3];

/**
 * Builds the row for one settings tab, with the tab's line icon drawn in
 * the palette (no file from the extension, so pages cannot detect it).
 */
function tabRow(tab: (typeof SETTINGS_TABS)[number], positions?: number[][]): ResultItem {
  return resultItem(
    { id: tab.id, providerId: SETTINGS_PROVIDER_ID, title: tab.label, subtitle: tabNote(tab, commandSymbol()), lineIcon: tab.icon },
    positions,
  );
}

/**
 * The built-in /settings command: lists the settings page's tabs, filtered
 * by what you type, and opens the settings page on the chosen one.
 */
export const settingsProvider: Provider = {
  id: SETTINGS_PROVIDER_ID,
  label: "Settings",
  prefix: SETTINGS_PREFIX,
  placeholder: "Open a settings tab",

  /**
   * Returns every settings tab, or those matching the typed words by name
   * or description.
   */
  async search(query) {
    const terms = splitTerms(query);
    if (terms.length === 0) return SETTINGS_TABS.map((t) => tabRow(t));
    return rankByFields([...SETTINGS_TABS], terms, (t) => [
      { text: t.label, weight: 1 },
      { text: tabNote(t, commandSymbol()), weight: 0.5 },
    ]).map(({ item, positions }) => tabRow(item, positions));
  },

  /**
   * Opens the settings page on the chosen tab.
   */
  async open(item) {
    if (isSettingsTab(item.id)) await openOptionsPage(item.id);
  },
};
