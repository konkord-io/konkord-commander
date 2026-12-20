import { CHROME_KEY_ROWS } from "./chrome-commands";
import { PALETTE_KEY_IDS, PALETTE_KEY_LABELS, PALETTE_KEY_NOTES } from "./palette-keys";
import { SETTINGS_TABS, type SettingsTab } from "./settings-tabs";

export interface SettingEntry {
  id: string;
  tab: SettingsTab;
  section: string;
  fold?: string;
  label: string;
  note: string;
}

type EntryInput = Omit<SettingEntry, "id">;

/**
 * Makes a stable id for a setting from its page and label, such as
 * "appearance.glow", used in the settings page's address to point at it.
 */
function settingId(tab: SettingsTab, label: string): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${tab}.${slug}`;
}

const MORE_APPEARANCE = "More appearance";

const ENTRIES: EntryInput[] = [
  { tab: "appearance", section: "Appearance", label: "Theme", note: "System, light or dark" },
  { tab: "appearance", section: "Appearance", label: "Accent colour", note: "Graphite, Konkord, Ocean, Forest, Dusk, Wine or Nordic: each a background colour and a highlight colour" },
  { tab: "appearance", section: "Appearance", label: "Width", note: "Small, normal or wide" },
  { tab: "appearance", section: "Appearance", fold: MORE_APPEARANCE, label: "Density", note: "Comfortable or compact" },
  { tab: "appearance", section: "Appearance", fold: MORE_APPEARANCE, label: "Group headers", note: "Left or centered" },
  { tab: "appearance", section: "Appearance", fold: MORE_APPEARANCE, label: "Blur page", note: "Softens the page behind the palette." },
  { tab: "appearance", section: "Appearance", fold: MORE_APPEARANCE, label: "Dim page", note: "How dark the page behind the palette gets. Light mode dims a little less." },
  { tab: "appearance", section: "Appearance", fold: MORE_APPEARANCE, label: "Glow", note: "A soft light in your accent's highlight colour behind the palette and on this page. 0% is none." },
  { tab: "appearance", section: "Appearance", fold: MORE_APPEARANCE, label: "Transparency", note: "How much of the page shows through the palette. 0% is solid." },
  { tab: "appearance", section: "Results", label: "Open with ↵", note: "Same tab, new tab or new window" },
  { tab: "appearance", section: "Results", label: "Show details", note: "The line under each title: URL or description. Hidden text is still searched." },
  { tab: "appearance", section: "Results", label: "Show info", note: "Right side: folder, window, time, Private… cycles both." },
  { tab: "palette", section: "Before you type", label: "Favorites", note: "How many favorites show before you type. The rest are behind “All favorites”." },
  { tab: "palette", section: "Before you type", label: "Recents", note: "How many recently opened pages show before you type. The rest are behind “All recents”." },
  { tab: "palette", section: "Before you type", label: "Recents in /tabs", note: "Lists the tabs you switched to, in any window, as a Recents group in /tabs. Off also stops noting tab switches." },
  { tab: "commands", section: "Command prefix", label: "Commands start with", note: "Type /history, or / alone to list them all." },
  { tab: "history", section: "Results", label: "Sort matches by", note: "Habit, best match, address or newest" },
  { tab: "history", section: "Stacks", label: "Fold stacks", note: "Always, over 3 pages or never" },
  { tab: "history", section: "Autostack", label: "Autostack", note: "Stacks a site's pages without a rule. Your own stacks come first." },
  { tab: "history", section: "Autostack", label: "Pages from one site, per day", note: "How many pages a site needs before they stack: 2 to 50" },
  ...PALETTE_KEY_IDS.map((id): EntryInput => ({ tab: "keyboard", section: "In the palette", label: PALETTE_KEY_LABELS[id], note: PALETTE_KEY_NOTES[id] })),
  ...CHROME_KEY_ROWS.map(({ label }): EntryInput => ({ tab: "keyboard", section: "Anywhere in Chrome", label, note: "" })),
  { tab: "backup", section: "Export/Import", label: "Export settings", note: "Downloads a .json file with your settings, commands and favorites." },
  { tab: "backup", section: "Export/Import", label: "Import settings", note: "Replaces your settings, commands and favorites with a file's, after asking." },
];

export const SETTINGS_INDEX: SettingEntry[] = ENTRIES.map((e) => ({ ...e, id: settingId(e.tab, e.label) }));

/**
 * Finds a setting in the index by its id.
 */
export function findSetting(id: string | undefined): SettingEntry | undefined {
  return id ? SETTINGS_INDEX.find((e) => e.id === id) : undefined;
}

/**
 * Says where a setting lives, as "Page › Section" (such as "Appearance ›
 * More appearance"), naming the folded section it sits in when it has
 * one, and the page only once when the section has the page's name.
 */
export function settingPlace(entry: SettingEntry): string {
  const page = SETTINGS_TABS.find((t) => t.id === entry.tab)?.label ?? entry.tab;
  const section = entry.fold ?? entry.section;
  return section === page ? page : `${page} › ${section}`;
}

/**
 * Writes a setting's label or note with the chosen command symbol: the
 * index spells commands with a "/" after a space, such as "Open /tabs",
 * while a slash inside a word, as in "Export/Import", stays.
 */
export function withSymbol(text: string, symbol: string): string {
  return text.replace(/(^|\s)\/(?=[a-z]|\s|$)/g, `$1${symbol}`);
}
