import { SETTINGS_TABS } from "../shared/settings-tabs";
import { showCurrentTab } from "./tabs";

const HIDE = "is-search-hidden";
const DIM = "is-search-dim";
const OPENED = "searchOpened";

/**
 * Tells whether an element is hidden by the page itself, not by the search:
 * a row such as the export question that only shows after a click.
 */
function hiddenByPage(node: Element, panel: Element): boolean {
  for (let at: Element | null = node; at && at !== panel; at = at.parentElement) {
    if ((at as HTMLElement).hidden) return true;
  }
  return false;
}

/**
 * Takes back everything a search changed: shows the rows and groups it hid,
 * folds the sections it opened, lifts the fade from the sidebar and removes
 * the "nothing matches" line.
 */
function reset(content: HTMLElement): void {
  content.classList.remove("is-searching");
  for (const node of document.querySelectorAll(`.${HIDE}`)) node.classList.remove(HIDE);
  for (const node of document.querySelectorAll(`.${DIM}`)) node.classList.remove(DIM);
  for (const fold of content.querySelectorAll<HTMLDetailsElement>("details")) {
    if (fold.dataset[OPENED]) {
      fold.open = false;
      delete fold.dataset[OPENED];
    }
  }
  const empty = document.getElementById("settings-search-empty");
  if (empty) empty.hidden = true;
}

/**
 * Filters one settings group by the search terms and reports whether
 * anything in it is left. A group whose heading matches is kept whole; in
 * any other group only matching rows stay, and a folded section stays,
 * opened, only when a row inside it matches.
 */
function filterGroup(group: HTMLElement, panel: HTMLElement, term: string): boolean {
  const heading = group.querySelector(":scope > h2, :scope > .opt-group-head h2");
  if (heading?.textContent?.toLowerCase().includes(term)) return true;
  let found = false;
  for (const row of group.querySelectorAll<HTMLElement>(".opt-row")) {
    const match = !hiddenByPage(row, panel) && (row.textContent ?? "").toLowerCase().includes(term);
    row.classList.toggle(HIDE, !match);
    found ||= match;
  }
  for (const fold of group.querySelectorAll<HTMLDetailsElement>("details")) {
    const inside = [...fold.querySelectorAll(".opt-row")].some((row) => !row.classList.contains(HIDE));
    fold.classList.toggle(HIDE, !inside);
    if (inside && !fold.open) {
      fold.open = true;
      fold.dataset[OPENED] = "1";
    }
  }
  group.classList.toggle(HIDE, !found);
  return found;
}

/**
 * Shows the settings that match the typed text across every page at once:
 * each page with a match is shown under its own name, pages without one
 * are hidden and their sidebar items faded. Empty text goes back to the
 * page that was open.
 */
function runSearch(input: HTMLInputElement, content: HTMLElement): void {
  reset(content);
  const term = input.value.trim().toLowerCase();
  if (!term) {
    showCurrentTab();
    return;
  }
  content.classList.add("is-searching");
  let any = false;
  for (const tab of SETTINGS_TABS) {
    const panel = document.getElementById(`panel-${tab.id}`);
    if (!panel) continue;
    let found = false;
    for (const group of panel.querySelectorAll<HTMLElement>(".opt-group")) {
      found = filterGroup(group, panel, term) || found;
    }
    panel.hidden = !found;
    document.getElementById(`tab-${tab.id}`)?.classList.toggle(DIM, !found);
    any ||= found;
  }
  const empty = document.getElementById("settings-search-empty");
  if (empty) {
    empty.textContent = `No settings match “${input.value.trim()}”.`;
    empty.hidden = any;
  }
}

/**
 * Wires the sidebar's search field. Typing filters the settings on every
 * page; esc empties the field; choosing a page in the sidebar, or a link
 * that changes the page, ends the search.
 */
export function initSettingsSearch(): void {
  const input = document.getElementById("settings-search") as HTMLInputElement | null;
  const content = document.getElementById("settings-content");
  if (!input || !content) return;
  const end = (): void => {
    if (!input.value) return;
    input.value = "";
    reset(content);
  };
  input.addEventListener("input", () => runSearch(input, content));
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !input.value) return;
    e.preventDefault();
    input.value = "";
    runSearch(input, content);
  });
  document.querySelector("[role=tablist]")?.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest("[data-tab]")) end();
  });
  window.addEventListener("hashchange", end);
}
