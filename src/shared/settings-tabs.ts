export const SETTINGS_TABS = [
  { id: "appearance", icon: "appearance", label: "Appearance", note: "Theme, accent colour, size, blur and how results open" },
  { id: "palette", icon: "palette", label: "Palette", note: "What the palette shows before you type, in every search" },
  { id: "commands", icon: "commands", label: "Commands", note: "Your / commands for bookmark folders, GitHub and custom sources" },
  { id: "keyboard", icon: "keyboard", label: "Keyboard", note: "Change the palette's keys, such as the gear menu and actions" },
  { id: "backup", icon: "transfer", label: "Export/Import", note: "Save your settings, commands and favorites to a file, or load them" },
  { id: "history", icon: "history", label: "History", note: "How /history sorts, stacks and leaves out pages" },
] as const;

/**
 * A tab's note with its command examples written with the chosen command
 * symbol: the notes spell commands with "/", such as "/history".
 */
export function tabNote(tab: (typeof SETTINGS_TABS)[number], symbol: string): string {
  return tab.note.replaceAll("/", symbol);
}

export type SettingsTab = (typeof SETTINGS_TABS)[number]["id"];

/**
 * Tells whether a string names one of the settings page's tabs.
 */
export function isSettingsTab(name: string | undefined): name is SettingsTab {
  return SETTINGS_TABS.some((t) => t.id === name);
}
