/**
 * The names of the Chrome keyboard commands declared in the manifest: the
 * palette toggle and the direct shortcuts for /tabs and /history. One map so
 * the background and the provider list never disagree on a spelling.
 */
export const CHROME_COMMANDS = {
  palette: "toggle-palette",
  tabs: "open-tabs",
  history: "open-history",
} as const;

export const CHROME_KEY_ROWS: readonly { label: string; command: string }[] = [
  { label: "Open or close the palette", command: CHROME_COMMANDS.palette },
  { label: "Open /tabs", command: CHROME_COMMANDS.tabs },
  { label: "Open /history", command: CHROME_COMMANDS.history },
];

export const SHORTCUTS_PAGE = "chrome://extensions/shortcuts";

/**
 * Reads the shortcut Chrome has for each of the extension's commands, by
 * command name; a command without one is left out, so the person may have
 * changed or removed any of them.
 */
export async function chromeShortcuts(): Promise<Map<string, string>> {
  const commands = await chrome.commands.getAll();
  return new Map(commands.flatMap((c) => (c.name && c.shortcut ? [[c.name, c.shortcut] as [string, string]] : [])));
}
