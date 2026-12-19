import { SETTINGS_TABS, type SettingsTab } from "../shared/settings-tabs";

const TABS = SETTINGS_TABS.map((t) => t.id);
type Tab = SettingsTab;

/**
 * Reads the tab named in the address (options.html#commands), falling back
 * to Appearance.
 */
function tabFromHash(): Tab {
  const name = location.hash.slice(1);
  return TABS.includes(name as Tab) ? (name as Tab) : "appearance";
}

/**
 * Shows one tab's panel, marks its button as selected and records it in
 * the address so a reload stays on the same tab.
 */
function showTab(tab: Tab, focus = false): void {
  for (const name of TABS) {
    const button = document.getElementById(`tab-${name}`);
    const panel = document.getElementById(`panel-${name}`);
    const active = name === tab;
    button?.setAttribute("aria-selected", String(active));
    button?.setAttribute("tabindex", active ? "0" : "-1");
    if (panel) panel.hidden = !active;
    if (active && focus) button?.focus();
  }
  if (location.hash.slice(1) !== tab) history.replaceState(null, "", `#${tab}`);
}

/**
 * Wires the Appearance, Commands, History, Keyboard and Export/Import tabs: click to switch, arrow keys to
 * move between them, and the address hash to pick the starting tab.
 */
export function initTabs(): void {
  const list = document.querySelector<HTMLElement>("[role=tablist]");
  if (!list) return;
  list.addEventListener("click", (e) => {
    const tab = (e.target as HTMLElement).closest<HTMLElement>("[data-tab]")?.dataset.tab as Tab | undefined;
    if (tab) showTab(tab);
  });
  list.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const index = TABS.indexOf(tabFromHash());
    const next = TABS[(index + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length];
    showTab(next, true);
  });
  window.addEventListener("hashchange", () => showTab(tabFromHash()));
  showTab(tabFromHash());
}
