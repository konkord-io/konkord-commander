export const SETTINGS_TABS = [
  { id: "appearance", icon: "appearance", label: "Appearance", note: "Theme, accent colour, size, blur and how results open" },
  { id: "commands", icon: "commands", label: "Commands", note: "Your / commands for bookmark folders, GitHub and custom sources" },
  { id: "history", icon: "history", label: "History", note: "How /history sorts, stacks and leaves out pages" },
  { id: "backup", icon: "transfer", label: "Export/Import", note: "Save your settings, commands and favorites to a file, or load them" },
] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number]["id"];

/**
 * Tells whether a string names one of the settings page's tabs.
 */
export function isSettingsTab(name: string | undefined): name is SettingsTab {
  return SETTINGS_TABS.some((t) => t.id === name);
}
