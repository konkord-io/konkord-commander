import { applySettingsTo, type Settings } from "../shared/settings";
import type { OpenMode, ResultItem, SearchResponse } from "../shared/types";

export interface PaletteHost {
  variant: "overlay" | "window" | "preview";
  settings: Settings;
  search(query: string, seq: number): Promise<SearchResponse>;
  open(item: ResultItem, mode: OpenMode): Promise<void>;
  onClose(): void;
  openSettings?(): void;
}

export interface PaletteHandle {
  destroy(): void;
  applySettings(settings: Settings): void;
}

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const SVG_NS = "http://www.w3.org/2000/svg";
const FOCUS_HINT = "Click here to search";

/**
 * Creates an element with a class name and optional text, keeping the DOM
 * building code short without resorting to innerHTML.
 */
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/**
 * Builds the magnifying-glass icon shown at the left of the search field.
 */
function searchIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "bp-search-icon");
  svg.setAttribute("aria-hidden", "true");
  const circle = document.createElementNS(SVG_NS, "circle");
  circle.setAttribute("cx", "10.5");
  circle.setAttribute("cy", "10.5");
  circle.setAttribute("r", "6.5");
  const line = document.createElementNS(SVG_NS, "line");
  line.setAttribute("x1", "15.5");
  line.setAttribute("y1", "15.5");
  line.setAttribute("x2", "21");
  line.setAttribute("y2", "21");
  svg.append(circle, line);
  return svg;
}

/**
 * Renders text into a container with the matched character positions
 * wrapped in <mark>, merging consecutive hits into one run.
 */
function renderHighlighted(container: HTMLElement, text: string, positions: number[]): void {
  container.textContent = "";
  if (positions.length === 0) {
    container.textContent = text;
    return;
  }
  const hits = new Set(positions);
  let i = 0;
  while (i < text.length) {
    const marked = hits.has(i);
    let j = i;
    while (j < text.length && hits.has(j) === marked) j++;
    const chunk = text.slice(i, j);
    if (marked) {
      const m = document.createElement("mark");
      m.textContent = chunk;
      container.append(m);
    } else {
      container.append(document.createTextNode(chunk));
    }
    i = j;
  }
}

/**
 * Builds one result row: favicon, highlighted title, highlighted URL and the
 * folder path on the right.
 */
function renderRow(item: ResultItem, index: number): HTMLLIElement {
  const li = el("li", "bp-row");
  li.setAttribute("role", "option");
  li.id = `bp-row-${index}`;
  li.dataset.index = String(index);
  const icon = el("img", "bp-icon");
  icon.alt = "";
  icon.decoding = "async";
  if (item.iconUrl) icon.src = item.iconUrl;
  const text = el("div", "bp-text");
  const title = el("div", "bp-title");
  renderHighlighted(title, item.title, item.titleMatches);
  const sub = el("div", "bp-sub");
  renderHighlighted(sub, item.subtitle, item.subtitleMatches);
  text.append(title, sub);
  li.append(icon, text);
  if (item.detail) {
    const detail = el("div", "bp-detail");
    renderHighlighted(detail, item.detail, item.detailMatches);
    detail.title = item.detail;
    li.append(detail);
  }
  return li;
}

/**
 * Builds the keyboard hint footer, using Mac symbols or Ctrl names per
 * platform, with a settings button at the right when the host can open the
 * options page.
 */
function renderFooter(onSettings?: () => void): HTMLElement {
  const footer = el("div", "bp-footer");
  const mod = IS_MAC ? "⌘" : "Ctrl+";
  const hints: [string, string][] = [
    ["↵", "Open"],
    [`${mod}↵`, "New tab"],
    ["⇧↵", "New window"],
    ["esc", "Close"],
  ];
  for (const [key, label] of hints) {
    const hint = el("span", "bp-hint");
    hint.append(el("kbd", "bp-kbd", key), document.createTextNode(label));
    footer.append(hint);
  }
  if (onSettings) {
    const button = el("button", "bp-settings", "⚙ Settings");
    button.type = "button";
    button.title = "Open Konkord Commander settings";
    button.addEventListener("mousedown", (e) => e.preventDefault());
    button.addEventListener("click", onSettings);
    footer.append(button);
  }
  return footer;
}

/**
 * Derives the open mode from modifier keys: the platform's primary modifier
 * opens a new tab, Shift opens a new window, and no modifier replaces the
 * current tab.
 */
function modeFromEvent(e: KeyboardEvent | MouseEvent): OpenMode {
  if (e.shiftKey) return "newWindow";
  if (IS_MAC ? e.metaKey : e.ctrlKey) return "newTab";
  if (e instanceof MouseEvent && e.button === 1) return "newTab";
  return "current";
}

/**
 * Mounts the Finder-style palette into a container (a shadow root for the
 * overlay, or a page element for the fallback window and the options-page
 * preview), wires keyboard and mouse handling, and runs a search on every
 * keystroke, dropping responses that arrive out of order. The preview
 * variant never takes focus, opens results or closes.
 */
export function createPalette(container: HTMLElement | ShadowRoot, host: PaletteHost): PaletteHandle {
  const live = host.variant !== "preview";
  const root = el("div", `bp-root bp-${host.variant}`);
  applySettingsTo(root, host.settings);
  const panel = el("div", "bp-panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Bookmark search");

  const bar = el("div", "bp-search");
  const input = el("input", "bp-input");
  input.type = "text";
  input.spellcheck = false;
  input.autocomplete = "off";
  input.placeholder = "Search bookmarks";
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-controls", "bp-results");
  input.setAttribute("aria-expanded", "true");
  const scope = el("span", "bp-scope", "Bookmarks");
  bar.append(searchIcon(), input, scope);

  const list = el("ul", "bp-results");
  list.id = "bp-results";
  list.setAttribute("role", "listbox");
  const empty = el("div", "bp-empty", "No matches");
  empty.hidden = true;

  const onSettings = host.openSettings
    ? () => {
        host.openSettings?.();
        if (live) close();
      }
    : undefined;
  panel.append(bar, list, empty, renderFooter(onSettings));
  root.append(panel);
  container.append(root);

  let items: ResultItem[] = [];
  let selected = 0;
  let seq = 0;
  let closed = false;
  let placeholder = input.placeholder;

  /**
   * Shows the "click to search" hint while the page lacks keyboard focus,
   * which happens when the shortcut is pressed from the address bar or
   * DevTools: Chrome never lets a page pull focus out of its own UI.
   */
  function syncFocusHint(): void {
    const away = live && !document.hasFocus();
    root.classList.toggle("bp-away", away);
    input.placeholder = away ? FOCUS_HINT : placeholder;
  }

  /**
   * Moves the caret into the search field as soon as the page regains focus,
   * whether by a click, Tab or F6, then clears the hint.
   */
  function onWindowFocus(): void {
    if (closed) return;
    input.focus({ preventScroll: true });
    syncFocusHint();
  }

  /**
   * Moves the selection highlight to a row and scrolls it into view.
   */
  function select(index: number): void {
    if (items.length === 0) return;
    selected = (index + items.length) % items.length;
    for (const row of list.children) row.removeAttribute("aria-selected");
    const row = list.children[selected] as HTMLElement | undefined;
    if (row) {
      row.setAttribute("aria-selected", "true");
      row.scrollIntoView({ block: "nearest" });
      input.setAttribute("aria-activedescendant", row.id);
    }
  }

  /**
   * Replaces the result list with a fresh response and resets selection to
   * the top row.
   */
  function render(response: SearchResponse): void {
    items = response.items;
    scope.textContent = response.providerLabel;
    placeholder = response.placeholder;
    syncFocusHint();
    list.textContent = "";
    items.forEach((item, i) => list.append(renderRow(item, i)));
    empty.hidden = items.length > 0;
    list.hidden = items.length === 0;
    select(0);
  }

  /**
   * Sends the current input to the background and renders the reply if no
   * newer search has started in the meantime.
   */
  async function runSearch(): Promise<void> {
    const mine = ++seq;
    try {
      const response = await host.search(input.value, mine);
      if (!closed && response && response.seq === seq) render(response);
    } catch (err) {
      console.warn("[konkord] search failed", err);
    }
  }

  /**
   * Hides the palette at once, waits for the host to open the result, then
   * tears down, so the fallback window is not closed mid-request.
   */
  async function openItem(index: number, mode: OpenMode): Promise<void> {
    const item = items[index];
    if (!item || closed || !live) return;
    root.hidden = true;
    try {
      await host.open(item, mode);
    } finally {
      close();
    }
  }

  /**
   * Tears the palette down once and tells the host, which removes the
   * overlay or closes the fallback window.
   */
  function close(): void {
    if (closed) return;
    closed = true;
    window.removeEventListener("focus", onWindowFocus);
    window.removeEventListener("blur", syncFocusHint);
    root.remove();
    host.onClose();
  }

  input.addEventListener("input", () => void runSearch());

  input.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    const ctrlOnly = e.ctrlKey && !e.metaKey && !e.altKey;
    if (e.key === "ArrowDown" || (ctrlOnly && e.key === "n")) {
      e.preventDefault();
      select(selected + 1);
    } else if (e.key === "ArrowUp" || (ctrlOnly && e.key === "p")) {
      e.preventDefault();
      select(selected - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      void openItem(selected, modeFromEvent(e));
    } else if (e.key === "Escape" && live) {
      e.preventDefault();
      close();
    }
  });

  list.addEventListener("mousemove", (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>(".bp-row");
    if (row && Number(row.dataset.index) !== selected) select(Number(row.dataset.index));
  });

  list.addEventListener("mousedown", (e) => e.preventDefault());

  list.addEventListener("click", (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>(".bp-row");
    if (row) void openItem(Number(row.dataset.index), modeFromEvent(e));
  });

  list.addEventListener("auxclick", (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>(".bp-row");
    if (row && e.button === 1) void openItem(Number(row.dataset.index), "newTab");
  });

  if (host.variant === "overlay") {
    root.addEventListener("mousedown", (e) => {
      if (e.target === root) close();
    });
  }

  if (live) {
    bar.addEventListener("click", () => input.focus({ preventScroll: true }));
    window.addEventListener("focus", onWindowFocus);
    window.addEventListener("blur", syncFocusHint);
    input.focus();
  }
  syncFocusHint();
  void runSearch();

  return {
    destroy: close,
    applySettings: (settings) => applySettingsTo(root, settings),
  };
}
