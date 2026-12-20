import { BUILTIN_ID, type BuiltinType } from "../../shared/commands";
import { rankByFields, splitTerms } from "../../shared/fuzzy";
import { findSetting, SETTINGS_INDEX, settingPlace, withSymbol, type SettingEntry } from "../../shared/settings-index";
import { isSettingsTab, SETTINGS_TABS, tabNote } from "../../shared/settings-tabs";
import { commandSymbol } from "../live-settings";
import type { Provider, ResultItem } from "../../shared/types";
import { openOptionsPage } from "../options-page";
import { markClose, resultItem } from "./rows";

const SETTINGS_PROVIDER_ID = BUILTIN_ID.settings;
const SETTINGS_PREFIX: BuiltinType = "settings";
const SETTING_ID_PREFIX = "setting:";
const SETTINGS_GROUP = "Settings";
const PAGES_GROUP = "Pages";

/**
 * Builds the row for one settings page, with the page's line icon drawn in
 * the palette (no file from the extension, so pages cannot detect it).
 */
function tabRow(tab: (typeof SETTINGS_TABS)[number], group?: string, positions?: number[][]): ResultItem {
  return resultItem(
    { id: tab.id, providerId: SETTINGS_PROVIDER_ID, title: tab.label, subtitle: tabNote(tab, commandSymbol()), lineIcon: tab.icon, ...(group ? { group } : {}) },
    positions,
  );
}

/**
 * Builds the row for one setting: its label, and where it lives as
 * "Page › Section" under it, written with the chosen command symbol.
 */
function settingRow(entry: SettingEntry, positions?: number[][]): ResultItem {
  return resultItem(
    {
      id: `${SETTING_ID_PREFIX}${entry.id}`,
      providerId: SETTINGS_PROVIDER_ID,
      title: withSymbol(entry.label, commandSymbol()),
      subtitle: settingPlace(entry),
      lineIcon: "setting",
      group: SETTINGS_GROUP,
    },
    positions,
  );
}

/**
 * Finds the settings that match the typed words, best first, from the one
 * index the settings page is described by: on the setting's label, where
 * it lives and its note. A label match weighs most.
 */
export function matchSettings(terms: string[], symbol: string): { entry: SettingEntry; positions: number[][]; close?: boolean }[] {
  return rankByFields(SETTINGS_INDEX, terms, (e) => [
    { text: withSymbol(e.label, symbol), weight: 1 },
    { text: settingPlace(e), weight: 0.4 },
    { text: withSymbol(e.note, symbol), weight: 0.3 },
  ]).map(({ item, positions, close }) => ({ entry: item, positions: [positions[0] ?? [], positions[1] ?? []], ...(close ? { close } : {}) }));
}

/**
 * The built-in /settings command: lists the settings pages before you
 * type; typing finds single settings (under Settings) and pages by name
 * (under Pages). ↵ opens the settings page on the chosen page, or on the
 * page of the chosen setting with that setting shown.
 */
export const settingsProvider: Provider = {
  id: SETTINGS_PROVIDER_ID,
  label: "Settings",
  prefix: SETTINGS_PREFIX,
  placeholder: "Search settings",
  enterLabel: "Open settings",

  /**
   * Returns every settings page, or the settings and the pages that
   * match the typed words.
   */
  async search(query) {
    const terms = splitTerms(query);
    if (terms.length === 0) return SETTINGS_TABS.map((t) => tabRow(t));
    const settings = matchSettings(terms, commandSymbol()).map(({ entry, positions, close }) => markClose(settingRow(entry, positions), close));
    const pages = rankByFields([...SETTINGS_TABS], terms, (t) => [{ text: t.label, weight: 1 }]).map(({ item, positions, close }) => markClose(tabRow(item, PAGES_GROUP, positions), close));
    return [...settings, ...pages];
  },

  /**
   * Opens the settings page on the chosen page, or on the chosen
   * setting's page, where it is shown and briefly marked.
   */
  async open(item) {
    const setting = item.id.startsWith(SETTING_ID_PREFIX) ? findSetting(item.id.slice(SETTING_ID_PREFIX.length)) : undefined;
    if (setting) await openOptionsPage(setting.tab, setting.id);
    else if (isSettingsTab(item.id)) await openOptionsPage(item.id);
  },
};
