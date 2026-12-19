import { findSetting, withSymbol } from "../shared/settings-index";
import { STACK_SETTING_PREFIX } from "../shared/container-actions";
import { SETTINGS_TABS, tabNote, type SettingsTab } from "../shared/settings-tabs";

const TABS = SETTINGS_TABS.map((t) => t.id);
type Tab = SettingsTab;

const FLASH = "is-flashed";
const REVEAL_TRIES = 20;
const REVEAL_RETRY_MS = 50;

/**
 * Reads the tab named in the address (options.html#commands, or
 * options.html#appearance/appearance.glow to point at one setting),
 * falling back to Appearance.
 */
function tabFromHash(): Tab {
  const name = location.hash.slice(1).split("/")[0];
  return TABS.includes(name as Tab) ? (name as Tab) : "appearance";
}

/**
 * Reads the setting named in the address after the page, if any.
 */
function settingFromHash(): string | undefined {
  return location.hash.slice(1).split("/")[1] || undefined;
}

/**
 * Finds the row of a setting from the settings index on its page, by its
 * label as the page shows it (written with the chosen command symbol),
 * or, for "stack-N" (from the palette's Edit this stack), the row of the
 * Nth History stack.
 */
function settingRow(id: string): HTMLElement | null {
  if (id.startsWith(STACK_SETTING_PREFIX)) {
    const index = id.slice(STACK_SETTING_PREFIX.length);
    return document.querySelector<HTMLElement>(`#history-stacks [data-stack-index="${CSS.escape(index)}"]`);
  }
  const entry = findSetting(id);
  const panel = entry && document.getElementById(`panel-${entry.tab}`);
  if (!entry || !panel) return null;
  const symbol = document.querySelector(".cmd-sym")?.textContent || "/";
  const label = withSymbol(entry.label, symbol);
  const rows = [...panel.querySelectorAll<HTMLElement>(".opt-row")];
  return rows.find((row) => row.querySelector(".opt-label")?.textContent?.trim() === label) ?? null;
}

/**
 * Shows the setting the address points at, as /settings in the palette
 * asks for: unfolds the section it sits in when that is folded, scrolls
 * it into the middle of the page and marks it for a moment. Rows drawn
 * after the page loads, such as the Keyboard shortcuts, are waited for a
 * little. The address then keeps just the page, so pointing at the same
 * setting again works.
 */
function revealSetting(id: string, tries = REVEAL_TRIES): void {
  const row = settingRow(id);
  if (!row) {
    if (tries > 0) window.setTimeout(() => revealSetting(id, tries - 1), REVEAL_RETRY_MS);
    return;
  }
  const fold = row.closest("details");
  if (fold) fold.open = true;
  row.scrollIntoView({ block: "center", behavior: "smooth" });
  row.classList.remove(FLASH);
  void row.offsetWidth;
  row.classList.add(FLASH);
  row.addEventListener("animationend", () => row.classList.remove(FLASH), { once: true });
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
  const setting = settingFromHash();
  if (location.hash.slice(1) !== tab) history.replaceState(null, "", `#${tab}`);
  if (setting) revealSetting(setting);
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
