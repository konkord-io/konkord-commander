import { SETTINGS_TABS, tabNote, type SettingsTab } from "../shared/settings-tabs";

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
 * Shows one tab's panel, marks its sidebar item as selected and records it
 * in the address so a reload stays on the same page.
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
 * Shows the page named in the address again, such as after a settings
 * search is cleared.
 */
export function showCurrentTab(): void {
  showTab(tabFromHash());
}

/**
 * Puts a head at the top of every page: the sidebar item's icon in a tile,
 * the page's name and its one-line note, the same note the palette's
 * settings command shows, written with the chosen command symbol.
 */
export function addPageHeads(symbol: string): void {
  for (const tab of SETTINGS_TABS) {
    const panel = document.getElementById(`panel-${tab.id}`);
    const icon = document.getElementById(`tab-${tab.id}`)?.querySelector("svg");
    if (!panel) continue;
    panel.querySelector(".opt-page-head")?.remove();
    const head = document.createElement("header");
    head.className = "opt-page-head";
    const tile = document.createElement("span");
    tile.className = "opt-page-icon";
    if (icon) tile.append(icon.cloneNode(true));
    const text = document.createElement("div");
    const title = document.createElement("h2");
    title.className = "opt-page-title";
    title.textContent = tab.label;
    const note = document.createElement("p");
    note.className = "opt-page-note";
    note.textContent = `${tabNote(tab, symbol)}.`;
    text.append(title, note);
    head.append(tile, text);
    panel.prepend(head);
  }
}

/**
 * Wires the sidebar's pages: click to switch, the up and down arrow keys to
 * move between them in sidebar order, and the address hash to pick the
 * starting page.
 */
export function initTabs(): void {
  const list = document.querySelector<HTMLElement>("[role=tablist]");
  if (!list) return;
  list.addEventListener("click", (e) => {
    const tab = (e.target as HTMLElement).closest<HTMLElement>("[data-tab]")?.dataset.tab as Tab | undefined;
    if (tab) showTab(tab);
  });
  list.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const index = TABS.indexOf(tabFromHash());
    const next = TABS[(index + (e.key === "ArrowDown" ? 1 : TABS.length - 1)) % TABS.length];
    showTab(next, true);
  });
  window.addEventListener("hashchange", () => showTab(tabFromHash()));
  showTab(tabFromHash());
}
