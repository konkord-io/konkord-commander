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
