import { el } from "../shared/dom";
import { HISTORY_DAYS, HISTORY_POOL_SIZE } from "../shared/history-filters";

export const PREVIEW_DELAY_MS = 150;
const DAY_MS = 24 * 60 * 60 * 1000;

let recentUrls: Promise<string[]> | null = null;

/**
 * Reads the URLs of the pages /history searches, the last 30 days, once
 * per visit to the settings page, so each rule can show what it covers.
 */
export function loadRecentUrls(): Promise<string[]> {
  recentUrls ??= chrome.history
    .search({ text: "", startTime: Date.now() - HISTORY_DAYS * DAY_MS, maxResults: HISTORY_POOL_SIZE })
    .then((items) => items.map((i) => i.url ?? "").filter(Boolean));
  return recentUrls;
}

/**
 * Builds a labelled text field in the settings page's boxed style.
 */
export function boxField(label: string, value: string, mono: boolean): { box: HTMLLabelElement; input: HTMLInputElement; caption: HTMLElement } {
  const box = el("label", "opt-box");
  const caption = el("small", undefined, label);
  const input = el("input", mono ? "opt-mono" : "");
  input.value = value;
  input.spellcheck = false;
  input.autocomplete = "off";
  box.append(caption, input);
  return { box, input, caption };
}

/**
 * Builds the list of example addresses under a rule's form, with the part
 * the rule matches marked.
 */
export function matchList(examples: { text: string; start: number; end: number }[], more: string): HTMLElement {
  const list = el("ul", "opt-matches");
  for (const ex of examples) {
    const item = el("li");
    item.append(ex.text.slice(0, ex.start), el("mark", undefined, ex.text.slice(ex.start, ex.end)), ex.text.slice(ex.end));
    list.append(item);
  }
  if (more) list.append(el("li", "opt-more-matches", more));
  return list;
}

/**
 * Builds the bottom row of a rule's form: a note or link on the left, then
 * the buttons.
 */
export function formActions(left: HTMLElement, buttons: HTMLElement[]): HTMLElement {
  const row = el("div", "opt-row opt-actions");
  row.append(left, ...buttons);
  return row;
}
