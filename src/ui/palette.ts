import { BUILTIN_PREFIXES, type CommandInfo } from "../shared/commands";
import { KEY_VIEW_TITLES, KEYS_PROVIDER_ID, type KeyView } from "../shared/shortcut-list";
import { rankByFields, splitTerms } from "../shared/fuzzy";
import { el } from "../shared/dom";
import { IS_MAC, MOD_LABEL } from "../shared/platform";
import { formatShortcut, shortcutFromEvent } from "../shared/shortcut";
import { applySettingsTo, nextRowLayout, OPEN_MODE_LABELS, resolveOpenMode, saveSettings, type Settings } from "../shared/settings";
import type { ActionDef, InfoCard, OpenMode, ResultItem, SearchResponse } from "../shared/types";
import logoUrl from "./logo.png?inline";
import { createBookmarkForm, type BookmarkFormHandle } from "./bookmark-form";
import type { SettingsTab } from "../shared/settings-tabs";
import { ACTION_ICONS, iconForAction, type ActionIcon } from "../shared/action-icons";
import { SAVE_KEY, type PickOption, type PickRequest } from "./form-field";
import { createExcludeForm, type ExcludeFormHandle } from "./exclude-form";
import { createStackForm, type StackFormHandle } from "./stack-form";
import { watchScrollEdges } from "./scroll-edges";
import { keyMatches, loadKeyboardLayout } from "./key-match";
import { createViewMenu, type MenuLink } from "./view-menu";

const ABOUT_PROVIDER_ID = "builtin:about";
import { commandHeadLength, commandText, isCommandQuery, isEmptyQuery, splitCommand } from "../shared/query";

export interface PaletteHost {
  variant: "overlay" | "window" | "preview";
  settings: Settings;
  initialQuery?: string;
  search(query: string, seq: number, limit?: number): Promise<SearchResponse>;
  open(item: ResultItem, mode: OpenMode): Promise<void>;
  onClose(): void;
  openSettings?(tab?: SettingsTab): void;
  actions?(item: ResultItem): Promise<ActionDef[]>;
  runAction?(item: ResultItem, actionId: string, value?: string, mode?: OpenMode): Promise<string | void>;
  commands?(): Promise<CommandInfo[]>;
  whatsNew?(): Promise<string | null>;
}

export interface PaletteHandle {
  destroy(): void;
  applySettings(settings: Settings): void;
  setQuery(query: string): boolean;
}

type View =
  | { kind: "results" }
  | { kind: "commands"; shown: CommandInfo[] }
  | { kind: "actions"; item: ResultItem; actions: ActionDef[]; shown: ActionDef[] }
  | { kind: "prompt"; item: ResultItem; action: ActionDef; actions?: ActionDef[] }
  | { kind: "confirm"; item: ResultItem; action: ActionDef; actions?: ActionDef[] }
  | { kind: "form"; item: ResultItem; action: ActionDef; actions?: ActionDef[]; form: BookmarkFormHandle | StackFormHandle | ExcludeFormHandle }
  | { kind: "pick"; request: PickRequest; shown: PickOption[]; form: FormView };

type FormView = Extract<View, { kind: "form" }>;

const SVG_NS = "http://www.w3.org/2000/svg";
const FOCUS_HINT = "Click here to search";
const COPIED_CLOSE_MS = 600;
const LOADING_DELAY_MS = 180;
const SLOW_LOADING_MS = 2500;
const SLOW_LOADING_TEXT = "Still loading… The first search downloads the full repo list, which takes a moment for large orgs.";
const TYPE_LABELS: Record<CommandInfo["type"], string> = { bookmarks: "Bookmarks", github: "GitHub", custom: "Custom", tabs: "Built-in", history: "Built-in", settings: "Built-in", about: "Built-in", keys: "Built-in" };

const HINTS: Record<View["kind"], [string, string][]> = {
  results: [],
  commands: [
    ["↵", "Select"],
    ["tab", "Complete"],
    ["esc", "Back"],
  ],
  actions: [
    ["↵", "Run"],
    ["esc", "Back"],
  ],
  prompt: [
    ["↵", "Save"],
    ["esc", "Back"],
  ],
  confirm: [
    ["↵", "Confirm"],
    ["esc", "Cancel"],
  ],
  form: [
    ["tab / ↵", "Next field"],
    [SAVE_KEY, "Save"],
    ["esc", "Back"],
  ],
  pick: [
    ["↑↓", "Move"],
    ["↵", "Choose"],
    ["esc", "Back to the form"],
  ],
};

const STACK_FORM_HINTS: [string, string][] = [
  ["tab / ↵", "Next field"],
  ["←→", "Match"],
  [SAVE_KEY, "Create stack"],
  ["esc", "Back"],
];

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
 * Builds the card a source can show above its results, such as /about's
 * logo, name, version and license line. It is not a result, so it cannot
 * be selected.
 */
function renderCard(card: InfoCard): HTMLLIElement {
  const li = el("li", "bp-card");
  li.setAttribute("role", "presentation");
  const logo = el("img", "bp-card-logo");
  logo.src = logoUrl;
  logo.alt = "";
  li.append(logo, el("div", "bp-card-title", card.title), el("div", "bp-card-sub", card.subtitle), el("div", "bp-card-note", card.note));
  return li;
}

/**
 * Keeps each folder name of a path such as "Projects / Styx platform" on
 * one line by joining its words with non-breaking spaces, so a long path
 * only wraps between folders. The length stays the same, so highlight
 * positions still match.
 */
function keepFolderNamesWhole(text: string): string {
  return text.split(" / ").map((part) => part.replace(/ /g, " ")).join(" / ");
}

/**
 * Drops the leading part a result allows to be dropped (such as
 * "Bookmarks bar / ") from the info on the right of each drawn row whose
 * info does not fit on one line, moving the highlights along with it.
 * Must run after the rows are in the document, since it measures them.
 */
function trimLongDetails(list: HTMLElement, items: ResultItem[]): void {
  for (const detail of list.querySelectorAll<HTMLElement>(".bp-row .bp-detail")) {
    const index = Number(detail.closest<HTMLElement>(".bp-row")?.dataset.index);
    const item = items[index];
    const cut = item?.detailTrim;
    if (!item?.detail || !cut || detail.offsetParent === null) continue;
    const lineHeight = parseFloat(getComputedStyle(detail).lineHeight) || 15;
    if (detail.scrollHeight < lineHeight * 1.5 && detail.scrollWidth <= detail.clientWidth + 1) continue;
    const matches = item.detailMatches.filter((p) => p >= cut).map((p) => p - cut);
    renderHighlighted(detail, keepFolderNamesWhole(item.detail.slice(cut)), matches);
  }
}

/**
 * Creates an empty list row with the ids and data the keyboard and mouse
 * handlers rely on.
 */
function baseRow(index: number, className = "bp-row"): HTMLLIElement {
  const li = el("li", className);
  li.setAttribute("role", "option");
  li.id = `bp-row-${index}`;
  li.dataset.index = String(index);
  return li;
}

/**
 * Builds one result row: favicon (or the action's line icon for rows in
 * the Actions group, never the site's favicon), highlighted title, the details line under it (URL or
 * description) and the info on the right (folder, window, time, flags).
 * The Show details and Show info settings hide the last two.
 */
function renderRow(item: ResultItem, index: number, expanded = false): HTMLLIElement {
  const li = baseRow(index, "bp-row");
  if (item.inStack) li.classList.add("bp-in-stack");
  let icon: HTMLElement;
  if (item.stack) {
    icon = folderIcon(expanded, item.stack.color);
  } else if (item.lineIcon) {
    const svg = actionIcon(item.lineIcon);
    svg.classList.add("bp-icon");
    icon = svg as unknown as HTMLElement;
  } else {
    const img = el("img", "bp-icon");
    img.alt = "";
    img.decoding = "async";
    if (item.iconUrl) img.src = item.iconUrl;
    icon = img;
  }
  const text = el("div", "bp-text");
  const title = el("div", "bp-title");
  renderHighlighted(title, item.title, item.titleMatches);
  const sub = el("div", "bp-sub");
  renderHighlighted(sub, item.subtitle, item.subtitleMatches);
  text.append(title, sub);
  if (item.favorite) {
    const wrap = el("span", "bp-icon-wrap");
    const star = el("span", "bp-star", "★");
    star.title = "Favorite";
    wrap.append(icon, star);
    li.append(wrap, text);
  } else {
    li.append(icon, text);
  }
  if (item.stack) {
    li.classList.add("bp-stack");
    li.classList.toggle("bp-stack-open", expanded);
    li.setAttribute("aria-expanded", String(expanded));
    const tag = el("div", "bp-stack-tag");
    if (item.stack.items.length < item.stack.count) tag.title = `Opens the first ${item.stack.items.length}`;
    tag.append(el("span", "bp-stack-count", String(item.stack.count)));
    li.append(tag);
  } else if (item.keys) {
    const caps = el("div", "bp-keys");
    for (const key of item.keys) caps.append(el("kbd", "bp-shortcut", key));
    li.append(caps);
  } else if (item.detail) {
    const detail = el("div", "bp-detail");
    renderHighlighted(detail, keepFolderNamesWhole(item.detail), item.detailMatches);
    detail.title = item.detail;
    li.append(detail);
  }
  return li;
}

const PAGE_SIZE = 50;
const SHEET_STEP_PX = 96;
const NEAR_END_PX = 160;
const NEAR_END_ROWS = 3;
const FOLDER_PATH = "M3 6.5A1.5 1.5 0 0 1 4.5 5h4l2 2h7A1.5 1.5 0 0 1 19 8.5v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 3 16.5z";
const FOLDER_OPEN_PATH =
  "M3 16.5v-10A1.5 1.5 0 0 1 4.5 5h4l2 2h6A1.5 1.5 0 0 1 18 8.5V10M3 16.5 5.4 11a1.5 1.5 0 0 1 1.4-1h12.4a1 1 0 0 1 .9 1.4l-2.3 5.6a1.5 1.5 0 0 1-1.4 1H4.5A1.5 1.5 0 0 1 3 16.5z";

/**
 * Draws the folder icon of a stack: closed while the stack is folded, open
 * while its rows are shown, in the tab group's colour when it has one.
 */
function folderIcon(open: boolean, color?: string): HTMLElement {
  const box = el("span", "bp-icon bp-folder-icon");
  if (color) box.dataset.color = color;
  box.setAttribute("aria-hidden", "true");
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 22 22");
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", open ? FOLDER_OPEN_PATH : FOLDER_PATH);
  svg.append(path);
  box.append(svg);
  return box;
}

/**
 * Builds a single-line row for an action or a confirmation, marked red when
 * it is destructive, with the action's own key on the right when it has
 * one (such as ⌘⇧S for Add to favorites).
 */
function renderActionRow(label: string, index: number, positions: number[], danger = false, shortcut?: string, icon?: ActionIcon): HTMLLIElement {
  const li = baseRow(index, `bp-row bp-action${danger ? " bp-danger" : ""}`);
  const title = el("div", "bp-title");
  renderHighlighted(title, label, positions);
  if (icon) li.append(actionIcon(icon));
  li.append(title);
  if (shortcut) li.append(el("kbd", "bp-shortcut", formatShortcut(`${IS_MAC ? "Meta" : "Ctrl"}+${shortcut}`, IS_MAC)));
  return li;
}

/**
 * Draws an action's line icon, in the accent colour (red for a dangerous
 * action, white on the selected row, as the stylesheet sets).
 */
function actionIcon(name: ActionIcon): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "bp-action-icon");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const markup = new DOMParser().parseFromString(`<svg xmlns="${SVG_NS}">${ACTION_ICONS[name]}</svg>`, "image/svg+xml");
  for (const shape of [...markup.documentElement.children]) svg.append(document.importNode(shape, true));
  return svg;
}

/**
 * Builds one row of a pick list, such as a bookmark folder: a folder icon,
 * the option's name and, under it, its detail (the folders above it), with
 * the typed words highlighted.
 */
function renderPickRow(option: PickOption, index: number, positions: number[][]): HTMLLIElement {
  const li = baseRow(index, "bp-row");
  const text = el("div", "bp-text");
  const title = el("div", "bp-title");
  renderHighlighted(title, option.title, positions[0] ?? []);
  const sub = el("div", "bp-sub");
  renderHighlighted(sub, option.detail ?? "", positions[1] ?? []);
  text.append(title, sub);
  li.append(folderIcon(false), text);
  return li;
}

/**
 * Tells whether a key event is the platform's ⌘⇧S / Ctrl+Shift+S chord that
 * marks or unmarks the selected result as a favorite.
 */
function isFavoriteChord(e: KeyboardEvent): boolean {
  const mod = IS_MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  return mod && !e.altKey && e.shiftKey && keyMatches(e, { char: "s", code: "KeyS" });
}

/**
 * Builds a row for the command list: the command as a key cap, written with
 * the chosen command symbol, the command's name, and on the right its type
 * and its own shortcut if it has one.
 */
function renderCommandRow(cmd: CommandInfo, index: number, positions: number[], symbol: string): HTMLLIElement {
  const li = baseRow(index, "bp-row bp-action bp-command");
  const prefix = el("kbd", "bp-prefix", commandText(symbol, cmd.prefix));
  const title = el("div", "bp-title");
  renderHighlighted(title, cmd.label, positions);
  const type = el("div", "bp-detail", TYPE_LABELS[cmd.type]);
  li.append(prefix, title, type);
  const keys = cmd.shortcutLabel || (cmd.shortcut ? formatShortcut(cmd.shortcut, IS_MAC) : "");
  if (keys) li.append(el("kbd", "bp-shortcut", keys));
  return li;
}

/**
 * Derives the open mode from the "Open with ↵" setting and the modifier
 * keys (see resolveOpenMode). A middle click always opens a new tab, as it
 * does on links.
 */
function modeFromEvent(e: KeyboardEvent | MouseEvent, base: OpenMode): OpenMode {
  if (e instanceof MouseEvent && e.button === 1) return "newTab";
  return resolveOpenMode(base, { primary: IS_MAC ? e.metaKey : e.ctrlKey, shift: e.shiftKey });
}

/**
 * Builds the results view's key hints, labelling ↵, ⌘↵ and ⇧↵ with where
 * they open under the current setting.
 */
export function resultHints(base: OpenMode): [string, string][] {
  /**
   * Names where a given open mode opens a result, for the hint text.
   */
  const label = (m: OpenMode): string => OPEN_MODE_LABELS[m];
  return [
    ["↵", label(base)],
    [`${MOD_LABEL}↵`, label(resolveOpenMode(base, { primary: true, shift: false }))],
    ["⇧↵", label(resolveOpenMode(base, { primary: false, shift: true }))],
    [`${MOD_LABEL}K`, "Actions"],
    ["esc", "Close"],
  ];
}

const ALT_LABEL = IS_MAC ? "⌥" : "Alt+";

/**
 * Tells whether a key event is the shortcut-list chord, ⇧⌘/ (Ctrl+Shift+/
 * elsewhere): Shift and ⌘ with the key that has "/" on it. That is the
 * ?/ key on a US keyboard (which then reports "?") and the 7 key on Nordic
 * and German keyboards, where Shift+7 types "/". Plain ⌘/ also works on
 * keyboards with a / key of its own.
 */
function isKeysChord(e: KeyboardEvent): boolean {
  const mod = IS_MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  if (!mod || e.altKey) return false;
  if (keyMatches(e, { char: "/", code: "Slash" })) return true;
  return e.shiftKey && (e.key === "?" || e.key === "7" || e.code === "Digit7");
}
/**
 * Moves the rows of one group to the front of a list, keeping the order
 * within the groups, so /keys starts with the shortcuts for where you came
 * from.
 */
function withGroupFirst(items: ResultItem[], group: string): ResultItem[] {
  return [...items.filter((i) => i.group === group), ...items.filter((i) => i.group !== group)];
}

/**
 * Tells whether a key event is the platform's ⌘. / Ctrl+. chord that cycles
 * the row layout between title only, with description, with both and with
 * info.
 */
function isLayoutChord(e: KeyboardEvent): boolean {
  const mod = IS_MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  return mod && !e.altKey && !e.shiftKey && keyMatches(e, { char: ".", code: "Period" });
}

/**
 * Tells whether a key event is the gear-menu chord, ⇧⌘; (Ctrl+Shift+;
 * elsewhere): Shift and ⌘ with the key that has ";" on it. That is the ;
 * key on a US keyboard (which then reports ":") and the comma key on
 * Nordic and German keyboards, where Shift+, types ";". Plain ⌘; also
 * works on keyboards with a ; key of its own.
 */
function isSettingsChord(e: KeyboardEvent): boolean {
  const mod = IS_MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  if (!mod || e.altKey) return false;
  if (keyMatches(e, { char: ";", code: "Semicolon" })) return true;
  return e.shiftKey && (e.key === ":" || e.key === "," || e.code === "Comma");
}
/**
 * Scrolls the result list just enough to show an element inside it, clear
 * of the stuck group header and of the faded edges, so the selected row is
 * never half hidden. Unlike scrollIntoView, it never scrolls anything
 * outside the list, so the page under the overlay stays where it is.
 */
function revealInList(list: HTMLElement, node: HTMLElement): void {
  const fade = parseFloat(getComputedStyle(list).getPropertyValue("--bp-fade")) || 0;
  const stick = parseFloat(list.style.getPropertyValue("--bp-stick")) || 0;
  const box = list.getBoundingClientRect();
  const item = node.getBoundingClientRect();
  const top = box.top + stick + fade;
  const bottom = box.bottom - fade;
  if (item.top < top) list.scrollTop -= top - item.top;
  else if (item.bottom > bottom) list.scrollTop += item.bottom - bottom;
}

/**
 * Tells whether a wheel event would scroll something inside the palette:
 * walks up from what is under the pointer to the palette root, looking for
 * an element that scrolls on the wheel's main axis and has room left in
 * that direction.
 */
function wheelScrollsInside(e: WheelEvent, root: HTMLElement): boolean {
  const vertical = Math.abs(e.deltaY) >= Math.abs(e.deltaX);
  const delta = vertical ? e.deltaY : e.deltaX;
  for (let node = e.target instanceof Element ? e.target : null; node && root.contains(node); node = node.parentElement) {
    const style = getComputedStyle(node);
    const overflow = vertical ? style.overflowY : style.overflowX;
    if (overflow !== "auto" && overflow !== "scroll") continue;
    const [pos, size, view] = vertical
      ? [node.scrollTop, node.scrollHeight, node.clientHeight]
      : [node.scrollLeft, node.scrollWidth, node.clientWidth];
    if (size <= view) continue;
    if (delta < 0 ? pos > 0 : pos + view < size - 1) return true;
  }
  return false;
}

/**
 * Tells whether a key event is the platform's ⌘K / Ctrl+K actions chord.
 */
function isActionsChord(e: KeyboardEvent): boolean {
  const mod = IS_MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  return mod && !e.altKey && !e.shiftKey && keyMatches(e, { char: "k", code: "KeyK" });
}

/**
 * Copies text to the clipboard, falling back to a temporary textarea and
 * execCommand on pages where the async Clipboard API is unavailable, such as
 * plain-http sites.
 */
async function copyText(text: string, scratch: HTMLElement): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.cssText = "position: fixed; opacity: 0; pointer-events: none;";
    scratch.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    if (!ok) throw new Error("Copy failed");
  }
}

/**
 * Mounts the Finder-style palette into a container (a shadow root for the
 * overlay, or a page element for the fallback window and the options-page
 * preview) and drives its views: search results, the ⌘K actions list for
 * the selected result, a text prompt for one-value actions, the bookmark
 * form for adding and editing bookmarks, the form for creating a history
 * stack, and a confirmation for
 * destructive actions. The overlay keeps the mouse wheel from scrolling
 * the page underneath; it only scrolls the palette's own list. The preview
 * variant never takes focus, opens results, shows actions or closes. It
 * starts with the host's
 * initial query, such as "/tabs ", and the returned setQuery switches to
 * another one, returning false when that query is already showing.
 */
export function createPalette(container: HTMLElement | ShadowRoot, host: PaletteHost): PaletteHandle {
  const live = host.variant !== "preview";
  if (live) loadKeyboardLayout();
  const root = el("div", `bp-root bp-${host.variant}`);
  if (host.variant === "overlay") {
    root.addEventListener(
      "wheel",
      (e) => {
        if (!wheelScrollsInside(e, root)) e.preventDefault();
      },
      { passive: false },
    );
  }
  let settings = host.settings;
  applySettingsTo(root, settings);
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
  const formTitle = el("span", "bp-form-title");
  bar.append(searchIcon(), input, formTitle, scope);

  const list = el("ul", "bp-results");
  list.id = "bp-results";
  list.setAttribute("role", "listbox");
  const unwatchEdges = watchScrollEdges(list, ".bp-group", ".bp-stack-box");
  const status = el("div", "bp-status");
  status.hidden = true;

  const footer = el("div", "bp-footer");
  const hintsBox = el("div", "bp-hints");
  footer.append(hintsBox);
  let settingsTab: SettingsTab | undefined;
  const menu = createViewMenu({
    modLabel: MOD_LABEL,
    shiftModLabel: IS_MAC ? "⇧⌘" : "Ctrl+Shift+",
    version: chrome.runtime.getManifest().version,
    icon: actionIcon,
    width: () => settings.width,
    setWidth: (width) => {
      applySettings({ ...settings, width });
      void saveSettings({ width });
    },
    switchRows: () => cycleRowLayout(),
    showKeys: () => {
      if (live) showKeys();
    },
    showAbout: () => {
      if (live) showCommand(BUILTIN_PREFIXES[2]);
    },
    openLink: (link) => {
      if (live) void openLink(link);
    },
    openSettings: host.openSettings
      ? () => {
          host.openSettings?.(settingsTab);
          if (live) close();
        }
      : null,
    settingsLabel: () => (settingsTab === "history" ? "History settings" : "Settings"),
  });
  footer.append(menu.button, menu.hint);
  if (live && host.whatsNew) {
    void host.whatsNew().then((version) => {
      if (!version || closed) return;
      const news = el("button", "bp-news");
      news.type = "button";
      news.append(el("span", "bp-news-dot"), `Updated to ${version} · What's new`);
      news.title = "Open the changelog";
      news.addEventListener("mousedown", (e) => e.preventDefault());
      news.addEventListener("click", () => void openLink("changelog"));
      footer.insertBefore(news, menu.button);
    });
  }

  const formHost = el("div", "bp-form-host");
  formHost.hidden = true;
  panel.append(bar, formHost, list, status, footer, menu.element);
  panel.addEventListener("mousedown", (e) => {
    const target = e.target as Node;
    if (!menu.element.contains(target) && !menu.button.contains(target)) menu.close();
  });
  root.append(panel);
  container.append(root);

  let view: View = { kind: "results" };
  let items: ResultItem[] = [];
  let foldedItems: ResultItem[] = [];
  const expandedStacks = new Set<string>();
  const foldedStacks = new Set<string>();
  const picked = new Map<string, ResultItem>();
  let multiSelect = false;
  let pageLimit = PAGE_SIZE;
  let more = false;
  let loadingMore = false;
  let keepScroll = false;
  let selected = 0;
  let seq = 0;
  let closed = false;
  let busy = false;
  let placeholder = input.placeholder;
  let providerLabel = scope.textContent ?? "";
  let providerId = "";
  let keysFirst: string | null = null;
  let keysReturn: string | null = null;
  let enterLabel: string | undefined;
  let savedQuery = "";
  let reselectId: string | null = null;
  let commands: CommandInfo[] = [];
  let emptyText: string | undefined;
  let message: string | undefined;
  let card: InfoCard | undefined;
  let loadingTimer: ReturnType<typeof setTimeout> | undefined;
  let hintsForRow = "";
  let flashStatus: string | null = null;

  /**
   * Tells whether the selected result is an action row, such as "Create
   * new bookmark", which ↵ opens as a form and which has no ⌘K menu.
   */
  function onActionRow(): boolean {
    return view.kind === "results" && !!items[selected]?.actionId;
  }

  /**
   * Names the kind of the selected result for the footer hints: an action
   * row, a folded or an open history stack, or "" for an ordinary result.
   */
  function rowKind(): string {
    const item = view.kind === "results" ? items[selected] : undefined;
    if (view.kind === "results" && picked.size > 0) return `picked:${picked.size}`;
    if (item?.actionId) return "action";
    if (item?.stack) return isOpen(item) ? "stack-open" : "stack";
    return "";
  }

  /**
   * Tells whether a stack row is open: a stack that starts open (a small
   * one, with "Stack when more than 3 pages") until you fold it, any other
   * stack once you open it.
   */
  function isOpen(item: ResultItem): boolean {
    if (!item.stack) return false;
    return item.stack.startOpen ? !foldedStacks.has(item.id) : expandedStacks.has(item.id);
  }

  /**
   * Lists the pages a row stands for when picked: the row itself, or every
   * page of a stack.
   */
  function pagesOf(item: ResultItem): ResultItem[] {
    return item.stack ? item.stack.items : [item];
  }

  /**
   * Tells whether a row is picked: a page that is, or a stack whose pages
   * all are.
   */
  function isPicked(item: ResultItem): boolean {
    return pagesOf(item).every((p) => picked.has(p.id));
  }

  /**
   * Picks or unpicks the row at index (a stack picks all its pages), when
   * the source lets you pick several results, and redraws the marks.
   */
  function pick(index: number, on?: boolean): void {
    const item = items[index];
    if (!multiSelect || view.kind !== "results" || !item || item.actionId) return;
    const next = on ?? !isPicked(item);
    for (const page of pagesOf(item)) {
      if (next) picked.set(page.id, page);
      else picked.delete(page.id);
    }
    syncPicks();
  }

  /**
   * Picks every row from the selected one to index, for ⇧click.
   */
  function pickRange(index: number): void {
    const [from, to] = selected <= index ? [selected, index] : [index, selected];
    for (let i = from; i <= to; i++) pick(i, true);
  }

  /**
   * Forgets the picked results.
   */
  function clearPicks(): void {
    if (picked.size === 0) return;
    picked.clear();
    syncPicks();
  }

  /**
   * Marks the picked rows in the list and updates the footer hints.
   */
  function syncPicks(): void {
    for (const row of list.querySelectorAll<HTMLElement>(".bp-row")) {
      const item = items[Number(row.dataset.index)];
      const on = !!item && picked.size > 0 && isPicked(item);
      row.classList.toggle("bp-picked", on);
      row.setAttribute("aria-checked", String(on));
    }
    if (view.kind === "results") setHints("results");
  }

  /**
   * Wraps the picked pages into one result for the ⌘K menu, so the actions
   * view, confirmations and messages work for several pages like for one.
   */
  function bulkItem(): ResultItem {
    const pages = [...picked.values()];
    const title = pages.length === 1 ? "1 page" : `${pages.length} pages`;
    return { id: "bulk", providerId: pages[0].providerId, title, subtitle: "", titleMatches: [], subtitleMatches: [], detailMatches: [], bulk: pages };
  }

  /**
   * Lists the results to show: the folded results from the provider, with
   * the pages of every expanded stack right under its row, in the stack's
   * group and marked as belonging to it.
   */
  function withExpandedStacks(): ResultItem[] {
    return foldedItems.flatMap((item) =>
      item.stack && isOpen(item)
        ? [item, ...item.stack.items.map((page) => ({ ...page, group: item.group, inStack: item.id }))]
        : [item],
    );
  }

  /**
   * Expands or folds the stack of the result at index (the stack's own row,
   * or a page inside it), keeping the stack's row selected. Pass open to
   * force a direction; nothing happens when the row is in no stack.
   */
  function toggleStack(index: number, open?: boolean): void {
    const item = items[index];
    const id = item?.stack ? item.id : item?.inStack;
    const row = foldedItems.find((i) => i.id === id);
    if (!id || !row?.stack || view.kind !== "results") return;
    const next = open ?? !isOpen(row);
    if (next === isOpen(row)) return;
    const changed = row.stack.startOpen ? foldedStacks : expandedStacks;
    if (next === !row.stack.startOpen) changed.add(id);
    else changed.delete(id);
    items = withExpandedStacks();
    reselectId = id;
    renderResults();
    setHints("results");
  }

  /**
   * Opens or folds every stack in the list at once (⌥→ and ⌥←). The
   * selected row stays selected, or, when its stack folds, the stack's row
   * is selected instead.
   */
  function setAllStacks(open: boolean): void {
    if (view.kind !== "results") return;
    const current = items[selected];
    for (const row of foldedItems) {
      if (!row.stack) continue;
      const changed = row.stack.startOpen ? foldedStacks : expandedStacks;
      if (open === !row.stack.startOpen) changed.add(row.id);
      else changed.delete(row.id);
    }
    items = withExpandedStacks();
    reselectId = !open && current?.inStack ? current.inStack : (current?.id ?? null);
    renderResults();
    setHints("results");
  }

  /**
   * Names the group of shortcuts that belongs to what the palette shows
   * now, so /keys opened with ⇧⌘/ lists it first.
   */
  function keysView(): KeyView {
    if (view.kind === "commands") return "commands";
    if (view.kind === "actions" || view.kind === "prompt" || view.kind === "confirm") return "actions";
    if (view.kind === "form" || view.kind === "pick") return "forms";
    return providerId === "builtin:history" || providerId === "builtin:tabs" ? "stacks" : "results";
  }

  /**
   * Switches the palette to a built-in command, such as /about, with
   * nothing typed after it.
   */
  function showCommand(prefix: string): void {
    if (view.kind === "form") clearForm();
    input.readOnly = false;
    input.value = `${commandText(settings.commandPrefix, prefix)} `;
    leaveCommands();
    input.focus({ preventScroll: true });
  }

  /**
   * Opens one of the gear menu's links (feedback, manual or changelog) in
   * a new tab through /about, which knows their addresses, and closes the
   * palette.
   */
  async function openLink(link: MenuLink): Promise<void> {
    if (closed) return;
    root.hidden = true;
    try {
      await host.open({ id: link, providerId: ABOUT_PROVIDER_ID, title: "", subtitle: "", titleMatches: [], subtitleMatches: [], detailMatches: [] }, "newTab");
    } finally {
      close();
    }
  }

  /**
   * Shows the shortcut list (⇧⌘/ or Keyboard shortcuts in the gear menu), with
   * the shortcuts for the current view first. esc then brings back what
   * was typed before.
   */
  function showKeys(): void {
    keysFirst = KEY_VIEW_TITLES[keysView()];
    if (providerId !== KEYS_PROVIDER_ID) keysReturn = input.value;
    if (view.kind === "form") clearForm();
    input.readOnly = false;
    input.value = `${commandText(settings.commandPrefix, BUILTIN_PREFIXES[4])} `;
    leaveCommands();
    input.focus({ preventScroll: true });
  }

  /**
   * Tells whether the caret sits at the end of the search field, or at the
   * start of what was typed after the command (such as right after
   * "/history "), with nothing selected, so ← and → can fold and expand
   * stacks without taking over moving the caret.
   */
  function caretAt(end: boolean): boolean {
    const start = commandHeadLength(input.value, settings.commandPrefix);
    const pos = input.selectionStart;
    if (pos === null || pos !== input.selectionEnd) return false;
    return end ? pos === input.value.length : pos <= start;
  }

  /**
   * Shows the key hints for the current view in the footer. Results show
   * the open-mode keys, unless the source has its own ↵ action (such as
   * /tabs switching to a tab), which then is the only ↵ hint. An action
   * row shows only ↵ and esc, since it opens a form and has no actions, and
   * so does a history stack, which ↵ expands or folds. confirmHint names
   * what ↵ does in a confirm step or a pick list.
   */
  function setHints(kind: View["kind"], confirmHint = "Confirm"): void {
    hintsBox.textContent = "";
    hintsForRow = rowKind();
    const results: [string, string][] = providerId === KEYS_PROVIDER_ID
      ? [["↑↓", "Scroll"], ["esc", keysReturn !== null ? "Back" : "Close"]]
      : picked.size > 0 && kind === "results"
      ? [["↵", `Open ${picked.size}`], [`${MOD_LABEL}K`, `Actions for ${picked.size} ${picked.size === 1 ? "page" : "pages"}`], ["⇧↑↓", "Pick more"], ["esc", "Clear selection"]]
      : hintsForRow === "action"
      ? [["↵", "Open"], ["esc", "Close"]]
      : hintsForRow === "stack"
        ? [["↵", "Expand stack"], [`${ALT_LABEL}→`, "Open all"], ["esc", "Close"]]
        : hintsForRow === "stack-open"
          ? [["↵", "Fold stack"], [`${ALT_LABEL}←`, "Fold all"], ["esc", "Close"]]
          : enterLabel
        ? [["↵", enterLabel], [`${MOD_LABEL}K`, "Actions"], ["esc", "Close"]]
        : resultHints(settings.openMode);
    const keys = kind === "results" ? results : kind === "confirm" ? [["↵", confirmHint], ...HINTS.confirm.slice(1)] : kind === "pick" ? [HINTS.pick[0], ["↵", confirmHint], HINTS.pick[2]] : (kind === "form" && view.kind === "form" && "hints" in view.form ? view.form.hints() : kind === "form" && view.kind === "form" && view.action.stackForm ? STACK_FORM_HINTS : HINTS[kind]);
    for (const [key, label] of keys) {
      const hint = el("span", "bp-hint");
      hint.append(el("kbd", "bp-kbd", key), document.createTextNode(label));
      hintsBox.append(hint);
    }
  }

  /**
   * Shows a message under the list, as an error in red or as plain info,
   * or hides it when text is empty.
   */
  function setStatus(text: string, isError = false): void {
    status.textContent = text;
    status.hidden = !text;
    status.classList.toggle("bp-error", isError);
  }

  /**
   * Shows the "click to search" hint while the page lacks keyboard focus,
   * which happens when the shortcut is pressed from the address bar or
   * DevTools: Chrome never lets a page pull focus out of its own UI.
   */
  function syncFocusHint(): void {
    const away = live && !document.hasFocus();
    root.classList.toggle("bp-away", away);
    if (view.kind === "results") input.placeholder = away ? FOCUS_HINT : placeholder;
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
   * Counts the rows the current view shows, for wrapping the selection.
   */
  function rowCount(): number {
    if (view.kind === "results") return items.length;
    if (view.kind === "commands" || view.kind === "actions" || view.kind === "pick") return view.shown.length;
    if (view.kind === "confirm") return 1;
    return 0;
  }

  /**
   * Moves the selection highlight to a row and scrolls it into view. In
   * the results, which can grow as you scroll, it stops at the first and
   * last row; the shorter lists (actions, commands) wrap around.
   */
  function select(index: number): void {
    const count = rowCount();
    if (count === 0) {
      if (view.kind === "results" && rowKind() !== hintsForRow) setHints("results");
      return;
    }
    selected = view.kind === "results" ? Math.min(Math.max(index, 0), count - 1) : (index + count) % count;
    const rows = list.querySelectorAll<HTMLElement>(".bp-row");
    for (const row of rows) row.removeAttribute("aria-selected");
    const row = rows[selected];
    if (row) {
      row.setAttribute("aria-selected", "true");
      const header = row.previousElementSibling;
      if (header instanceof HTMLElement && header.classList.contains("bp-group")) revealInList(list, header);
      revealInList(list, row);
      input.setAttribute("aria-activedescendant", row.id);
    }
    if (view.kind === "results" && rowKind() !== hintsForRow) setHints("results");
  }

  /**
   * Draws the search results, under the source's card when it has one
   * (such as /about's), with a small header above each group of
   * results that share a group name, and keeps the selection on the result
   * that was just edited when there is one. Headers are not selectable.
   * With no results it shows the source's message (such as "Unknown
   * command /ddk") or why the list is empty.
   */
  function renderResults(): void {
    const top = list.scrollTop;
    list.textContent = "";
    if (card) list.append(renderCard(card));
    appendRows(0);
    trimLongDetails(list, items);
    if (picked.size > 0) syncPicks();
    list.hidden = items.length === 0;
    const why = message ?? (emptyText && isEmptyQuery(input.value, settings.commandPrefix) ? emptyText : "No matches");
    setStatus(items.length === 0 ? (flashStatus ? `${flashStatus}. ${why}` : why) : (flashStatus ?? ""));
    flashStatus = null;
    if (keepScroll) list.scrollTop = top;
    keepScroll = false;
    const keep = reselectId ? items.findIndex((i) => i.id === reselectId) : -1;
    reselectId = null;
    select(keep >= 0 ? keep : 0);
  }

  /**
   * Adds the result rows from index `from` on to the end of the list, with
   * a group header wherever the group changes. An open stack and its pages
   * go together in one card that ends with a line telling how many of its
   * pages are shown.
   */
  function appendRows(from: number): void {
    let group = from > 0 ? items[from - 1]?.group : undefined;
    let box: { stack: ResultItem; rows: HTMLElement } | null = null;
    const closeBox = (): void => {
      if (box) box.rows.append(stackEnd(box.stack));
      box = null;
    };
    for (let i = from; i < items.length; i++) {
      const item = items[i];
      if (box && item.inStack !== box.stack.id) closeBox();
      if (item.group && item.group !== group) {
        const header = el("li", "bp-group", item.group);
        header.setAttribute("role", "presentation");
        list.append(header);
      }
      group = item.group;
      const row = renderRow(item, i, isOpen(item));
      if (box) {
        box.rows.append(row);
      } else if (item.stack && isOpen(item)) {
        const card = el("li", "bp-stack-box");
        card.setAttribute("role", "presentation");
        const rows = el("ul", "bp-stack-list");
        rows.setAttribute("role", "group");
        rows.setAttribute("aria-label", item.title);
        rows.append(row);
        card.append(rows);
        list.append(card);
        box = { stack: item, rows };
      } else {
        list.append(row);
      }
    }
    closeBox();
  }

  /**
   * Builds the line that closes an open stack's card: how many of its pages
   * are shown, and the keys that fold it.
   */
  function stackEnd(stack: ResultItem): HTMLElement {
    const end = el("li", "bp-stack-end");
    end.setAttribute("role", "presentation");
    const shown = stack.stack?.items.length ?? 0;
    const count = stack.stack?.count ?? shown;
    const keys = el("span", "bp-stack-end-keys");
    keys.append(el("kbd", "bp-shortcut", "←"), " fold · ", el("kbd", "bp-shortcut", `${ALT_LABEL}←`), " fold all");
    end.append(el("span", "", shown < count ? `Showing ${shown} of ${count}` : `${count} ${count === 1 ? "page" : "pages"}`), keys);
    return end;
  }

  /**
   * Describes what a result row shows, to tell whether a row already drawn
   * can stay as it is when more results arrive.
   */
  function rowKey(item: ResultItem): string {
    return [item.id, item.title, item.subtitle, item.detail ?? "", item.favorite ? 1 : 0, item.stack?.count ?? "", isOpen(item) ? 1 : 0, item.group ?? ""].join("\u0000");
  }

  /**
   * Shows or hides a quiet "Loading more…" row at the end of the results.
   */
  function showLoadingRow(on: boolean): void {
    list.querySelector(".bp-more")?.remove();
    if (!on) return;
    const row = el("li", "bp-more", "Loading more…");
    row.setAttribute("role", "presentation");
    list.append(row);
  }

  /**
   * Stores a fresh search response and draws it if the results view is
   * still showing. When it only adds rows after the ones already shown, as
   * loading more does, just the new rows are added, so nothing flickers.
   */
  function onResults(response: SearchResponse): void {
    const before = items;
    const previousProvider = providerId;
    providerId = response.providerId;
    root.classList.toggle("bp-sheet", providerId === KEYS_PROVIDER_ID);
    foldedItems = providerId === KEYS_PROVIDER_ID && keysFirst ? withGroupFirst(response.items, keysFirst) : response.items;
    items = withExpandedStacks();
    providerLabel = response.providerLabel;
    placeholder = response.placeholder;
    emptyText = response.emptyText;
    message = response.message;
    card = response.card;
    multiSelect = !!response.multiSelect;
    more = !!response.more;
    if (!multiSelect) picked.clear();
    const hintsChanged = enterLabel !== response.enterLabel || providerId !== previousProvider;
    enterLabel = response.enterLabel;
    if (view.kind !== "results") return;
    if (hintsChanged) setHints("results");
    scope.textContent = providerLabel;
    syncFocusHint();
    const appended =
      keepScroll && before.length > 0 && items.length >= before.length && before.every((item, i) => rowKey(item) === rowKey(items[i]));
    if (!appended) {
      renderResults();
      return;
    }
    keepScroll = false;
    reselectId = null;
    showLoadingRow(false);
    appendRows(before.length);
    trimLongDetails(list, items);
    if (picked.size > 0) syncPicks();
  }

  /**
   * Sends the current input to the background and renders the reply if no
   * newer search has started in the meantime. Shows "Loading…" when the
   * answer takes a moment, such as the first download of a GitHub org's
   * repos, and shows errors in place of the results.
   */
  async function runSearch(query = input.value): Promise<void> {
    const mine = ++seq;
    const limit = pageLimit;
    clearTimeout(loadingTimer);
    loadingTimer = setTimeout(() => {
      if (mine !== seq || view.kind !== "results" || loadingMore) return;
      setStatus("Loading…");
      loadingTimer = setTimeout(() => {
        if (mine === seq && view.kind === "results") setStatus(SLOW_LOADING_TEXT);
      }, SLOW_LOADING_MS);
    }, LOADING_DELAY_MS);
    try {
      const response = await host.search(query, mine, limit);
      if (!closed && response && response.seq === seq) onResults(response);
    } catch (err) {
      if (!closed && mine === seq && view.kind === "results") {
        const prefix = splitCommand(query, settings.commandPrefix)?.name;
        const cmd = commands.find((c) => c.prefix === prefix);
        if (cmd) scope.textContent = cmd.label;
        items = [];
        list.textContent = "";
        list.hidden = true;
        setStatus((err as Error).message, true);
      }
    } finally {
      if (mine === seq) {
        clearTimeout(loadingTimer);
        if (loadingMore) showLoadingRow(false);
        loadingMore = false;
      }
    }
  }

  /**
   * Asks the source for the next page of results when it has more and the
   * list is scrolled, or the selection moved, near its end. The list keeps
   * its scroll position and selection while the new rows are added.
   */
  function loadMore(): void {
    if (!more || loadingMore || view.kind !== "results" || closed) return;
    loadingMore = true;
    pageLimit += PAGE_SIZE;
    keepScroll = true;
    reselectId = items[selected]?.id ?? null;
    showLoadingRow(true);
    void runSearch();
  }

  /**
   * Counts how many rows fit in the visible part of the list, less one so
   * a page step keeps the last row in sight, for PgUp and PgDn.
   */
  function rowsPerPage(): number {
    const row = list.querySelector<HTMLElement>(".bp-row");
    const height = row?.offsetHeight || 40;
    return Math.max(1, Math.floor(list.clientHeight / height) - 1);
  }

  /**
   * Moves the selection a page up or down (PgUp, PgDn, or fn+↑/↓ on a Mac),
   * stopping at the first and last row, and loads more results when it
   * gets near the end of a list that has more.
   */
  function pageStep(direction: 1 | -1): void {
    const count = rowCount();
    if (count === 0) return;
    const target = Math.min(Math.max(selected + direction * rowsPerPage(), 0), count - 1);
    if (direction > 0 && view.kind === "results" && target >= items.length - NEAR_END_ROWS) loadMore();
    select(target);
  }

  /**
   * Tells whether the result list is scrolled to within a few rows of its
   * end, or is too short to scroll at all.
   */
  function nearEnd(): boolean {
    return list.scrollTop + list.clientHeight >= list.scrollHeight - NEAR_END_PX;
  }

  /**
   * Shows the "/" command list, filtered by what follows the slash, with
   * the prefix and the name both matched fuzzily.
   */
  function showCommands(): void {
    const term = input.value.slice(settings.commandPrefix.length);
    const rows = term
      ? rankByFields(commands, [term], (cmd) => [{ text: cmd.prefix, weight: 1 }, { text: cmd.label, weight: 0.6 }])
      : commands.map((item) => ({ item, positions: [[], []] }));
    view = { kind: "commands", shown: rows.map((r) => r.item) };
    scope.textContent = "Commands";
    setHints("commands");
    list.textContent = "";
    rows.forEach((r, i) => list.append(renderCommandRow(r.item, i, r.positions[1] ?? [], settings.commandPrefix)));
    list.hidden = rows.length === 0;
    if (commands.length === 0) setStatus("No commands yet. Add them in ⚙ Settings.");
    else setStatus(rows.length === 0 ? "No matching commands" : "");
    select(0);
  }

  /**
   * Finds the command whose own shortcut was pressed, in the results or
   * command list (not while a menu, prompt or confirmation is open).
   */
  function commandForKey(e: KeyboardEvent): CommandInfo | undefined {
    if (view.kind !== "results" && view.kind !== "commands") return undefined;
    const pressed = shortcutFromEvent(e);
    return pressed ? commands.find((c) => c.shortcut === pressed) : undefined;
  }

  /**
   * Fills in a command's prefix ("/gha ") and starts searching with it.
   */
  function completeCommand(cmd: CommandInfo | undefined): void {
    if (!cmd) return;
    input.value = `${commandText(settings.commandPrefix, cmd.prefix)} `;
    leaveCommands();
  }

  /**
   * Switches from the command list back to searching with what is typed.
   */
  function leaveCommands(): void {
    clearForm();
    view = { kind: "results" };
    scope.textContent = providerLabel;
    setHints("results");
    setStatus("");
    list.textContent = "";
    void runSearch();
  }

  /**
   * Reacts to typing in the results or command list: a "/" with no space
   * yet shows the commands, anything else searches.
   */
  function onQueryInput(): void {
    pageLimit = PAGE_SIZE;
    if (isCommandQuery(input.value, settings.commandPrefix) && host.commands) showCommands();
    else if (view.kind === "commands") leaveCommands();
    else void runSearch();
  }

  /**
   * Returns to the search results with the query that was there before the
   * actions menu opened, and searches again so edits show up. A flash
   * message (such as what a custom source said about an action it ran)
   * shows under the results once they are drawn.
   */
  function showResults(reselect?: string, flash?: string): void {
    flashStatus = flash ?? null;
    clearForm();
    view = { kind: "results" };
    input.readOnly = false;
    input.value = savedQuery;
    scope.textContent = providerLabel;
    setHints("results");
    setStatus("");
    reselectId = reselect ?? null;
    syncFocusHint();
    void runSearch();
  }

  /**
   * Draws the actions list, filtered by what is typed with the same fuzzy
   * matcher as the search.
   */
  function renderActions(): void {
    if (view.kind !== "actions") return;
    const terms = splitTerms(input.value);
    const rows = terms.length
      ? rankByFields(view.actions, terms, (action) => [{ text: action.label, weight: 1 }])
      : view.actions.map((item) => ({ item, positions: [[]] }));
    view.shown = rows.map((r) => r.item);
    list.textContent = "";
    rows.forEach((r, i) => list.append(renderActionRow(r.item.label, i, r.positions[0] ?? [], r.item.danger, r.item.shortcut, iconForAction(r.item))));
    list.hidden = rows.length === 0;
    setStatus(rows.length === 0 ? "No matching actions" : "");
    select(0);
  }

  /**
   * Opens the ⌘K actions menu for the selected result, asking its provider
   * what can be done to it.
   */
  async function showActions(item: ResultItem, known?: ActionDef[]): Promise<void> {
    if (!host.actions) return;
    if (view.kind === "results") savedQuery = input.value;
    let actions = known;
    if (!actions) {
      try {
        actions = await host.actions(item);
      } catch (err) {
        setStatus((err as Error).message, true);
        return;
      }
    }
    if (closed) return;
    if (actions.length === 0) {
      setStatus("No actions for this result");
      return;
    }
    clearForm();
    view = { kind: "actions", item, actions, shown: actions };
    input.readOnly = false;
    input.value = "";
    input.placeholder = `Actions for “${item.title}”`;
    scope.textContent = "Actions";
    setHints("actions");
    renderActions();
    input.focus({ preventScroll: true });
  }

  /**
   * Starts an action for a result, from the ⌘K menu (actions is that menu,
   * for going back to it) or from an action row in the results: prompts,
   * confirmations and forms get their own view, Copy runs straight away,
   * flashes "Copied" and closes, Open hands off and closes, and Run does its
   * work while showing its busy label, then returns to the results with the
   * same query and shows the message the provider returned, if any.
   */
  async function chooseAction(item: ResultItem, action: ActionDef, actions: ActionDef[] | undefined, mode: OpenMode = "current"): Promise<void> {
    if (action.kind === "run") {
      if (!host.runAction || busy) return;
      busy = true;
      setStatus(action.busyLabel ?? "Working…");
      try {
        const message = await host.runAction(item, action.id);
        if (item.bulk) picked.clear();
        if (!closed) showResults(item.id, message || undefined);
      } catch (err) {
        setStatus((err as Error).message, true);
      } finally {
        busy = false;
      }
      return;
    }
    if (action.kind === "open") {
      if (!host.runAction || !live) return;
      root.hidden = true;
      try {
        await host.runAction(item, action.id, undefined, mode);
      } finally {
        close();
      }
      return;
    }
    if (action.kind === "copy") {
      try {
        await copyText(action.text ?? "", root);
        scope.textContent = "Copied";
        setStatus(`Copied ${action.text ?? ""}`);
        setTimeout(close, COPIED_CLOSE_MS);
      } catch (err) {
        setStatus((err as Error).message, true);
      }
      return;
    }
    if (action.kind === "form") {
      showForm(item, action, actions);
      return;
    }
    if (action.kind === "prompt") {
      view = { kind: "prompt", item, action, actions };
      list.textContent = "";
      list.hidden = true;
      input.readOnly = false;
      input.value = action.initialValue ?? "";
      input.placeholder = action.placeholder ?? "";
      scope.textContent = action.label;
      setHints("prompt");
      setStatus("");
      input.focus({ preventScroll: true });
      input.select();
      return;
    }
    view = { kind: "confirm", item, action, actions };
    input.value = "";
    input.readOnly = true;
    input.placeholder = `${action.confirmLabel ?? action.label}?`;
    scope.textContent = action.label;
    list.textContent = "";
    list.append(renderActionRow(action.confirmLabel ?? action.label, 0, [], action.danger, undefined, iconForAction(action)));
    list.hidden = false;
    setHints("confirm", action.confirmHint);
    setStatus("");
    select(0);
  }

  /**
   * Opens the bookmark form for an action, under the search bar in place of
   * the list. Coming from the ⌘K menu, esc goes back to it; coming from an
   * action row in the results, esc goes back to the results.
   */
  function showForm(item: ResultItem, action: ActionDef, actions?: ActionDef[]): void {
    const spec = action.form ?? action.stackForm ?? action.excludeForm;
    if (!spec) return;
    clearForm();
    const callbacks = { onSubmit: () => void submitForm(), onBack: back, onHintsChange: () => setHints("form"), choose: showPick };
    const form = action.form
      ? createBookmarkForm(action.form, callbacks)
      : action.stackForm
        ? createStackForm(action.stackForm, callbacks)
        : createExcludeForm(action.excludeForm!, callbacks);
    view = { kind: "form", item, action, actions, form };
    input.readOnly = true;
    input.value = "";
    bar.classList.add("bp-search-form");
    formTitle.textContent = spec.title;
    scope.textContent = providerLabel;
    if (action.excludeForm) {
      settingsTab = "history";
    }
    list.textContent = "";
    list.hidden = true;
    formHost.append(form.element);
    formHost.hidden = false;
    setHints("form");
    setStatus("");
    form.focus();
  }

  /**
   * Opens a pick list over a form, such as the bookmark form's folders: the
   * search bar becomes a filter with the request's placeholder and tag, the
   * options are listed as rows with the current one selected, ↵ or a click
   * picks one and esc goes back to the form unchanged.
   */
  function showPick(request: PickRequest): void {
    if (view.kind !== "form") return;
    const form = view;
    view = { kind: "pick", request, shown: request.options, form };
    formHost.hidden = true;
    bar.classList.remove("bp-search-form");
    input.readOnly = false;
    input.value = "";
    input.placeholder = request.placeholder;
    scope.textContent = request.tag;
    input.focus({ preventScroll: true });
    renderPick(request.selectedId);
  }

  /**
   * Lists the pick options that match what is typed, best first, and
   * selects the current option (before anything is typed) or the best match.
   */
  function renderPick(selectedId?: string): void {
    if (view.kind !== "pick") return;
    const terms = splitTerms(input.value);
    const rows = terms.length
      ? rankByFields(view.request.options, terms, (o) => [
          { text: o.title, weight: 1 },
          { text: o.detail ?? "", weight: 0.5 },
        ])
      : view.request.options.map((item) => ({ item, positions: [[], []] }));
    view.shown = rows.map((r) => r.item);
    list.textContent = "";
    rows.forEach((r, i) => list.append(renderPickRow(r.item, i, r.positions)));
    list.hidden = rows.length === 0;
    setHints("pick", view.request.enterLabel);
    setStatus(rows.length === 0 ? "Nothing matches" : "");
    const at = selectedId ? view.shown.findIndex((o) => o.id === selectedId) : -1;
    select(Math.max(0, at));
  }

  /**
   * Leaves the pick list and returns to its form as it was, telling the
   * form which option was picked, or null when esc went back.
   */
  function finishPick(id: string | null): void {
    if (view.kind !== "pick") return;
    const { request, form } = view;
    view = form;
    list.textContent = "";
    list.hidden = true;
    setStatus("");
    input.value = "";
    input.readOnly = true;
    bar.classList.add("bp-search-form");
    scope.textContent = providerLabel;
    formHost.hidden = false;
    setHints("form");
    request.onChosen(id);
  }

  /**
   * Removes the bookmark, stack or exclude form when leaving its view and
   * puts the search bar back, so the search input can take focus again.
   */
  function clearForm(): void {
    formHost.textContent = "";
    formHost.hidden = true;
    bar.classList.remove("bp-search-form");
    formTitle.textContent = "";
    settingsTab = undefined;
  }

  /**
   * Saves the bookmark, stack or exclude form through the provider and goes back to
   * the results with the provider's confirmation (such as where the
   * bookmark went), or shows what went wrong (such as an invalid URL or
   * regular expression) under the form and stays.
   */
  async function submitForm(): Promise<void> {
    if (view.kind !== "form" || busy || !host.runAction) return;
    const { item, action, form } = view;
    busy = true;
    setStatus("Saving…");
    try {
      const message = await host.runAction(item, action.id, JSON.stringify(form.value()));
      if (!closed) {
        clearForm();
        input.focus({ preventScroll: true });
        showResults(item.id, message || undefined);
      }
    } catch (err) {
      setStatus((err as Error).message, true);
    } finally {
      busy = false;
    }
  }

  /**
   * Marks or unmarks a result as a favorite (⌘⇧S), then searches again so
   * it moves in or out of the Favorites group and stays selected, and says
   * which it was.
   */
  async function toggleFavorite(item: ResultItem): Promise<void> {
    if (busy || !host.runAction) return;
    busy = true;
    try {
      if (view.kind === "results") savedQuery = input.value;
      const message = await host.runAction(item, "favorite");
      if (!closed) {
        input.focus({ preventScroll: true });
        showResults(item.id, message || undefined);
      }
    } catch (err) {
      setStatus((err as Error).message, true);
    } finally {
      busy = false;
    }
  }

  /**
   * Opens what an action row in the results stands for, such as "Create
   * new bookmark": asks the provider for the row's actions and starts the
   * one the row names (a form, a confirmation, or an open, copy or run
   * action), instead of opening a page.
   */
  async function startRowAction(item: ResultItem, mode: OpenMode): Promise<void> {
    if (!host.actions || !live) return;
    savedQuery = input.value;
    try {
      const actions = await host.actions(item);
      const action = actions.find((a) => a.id === item.actionId);
      if (!closed && action) await chooseAction(item, action, undefined, mode);
    } catch (err) {
      setStatus((err as Error).message, true);
    }
  }

  /**
   * Runs the action in the prompt or confirm view through the provider, then
   * goes back to the results, or shows the error and stays put.
   */
  async function submitAction(): Promise<void> {
    if ((view.kind !== "prompt" && view.kind !== "confirm") || busy || !host.runAction) return;
    const { item, action } = view;
    busy = true;
    try {
      const message = await host.runAction(item, action.id, view.kind === "prompt" ? input.value : undefined);
      if (item.bulk) picked.clear();
      if (!closed) showResults(action.removesItem ? undefined : item.id, message || undefined);
    } catch (err) {
      setStatus((err as Error).message, true);
    } finally {
      busy = false;
    }
  }

  /**
   * Goes one level back: from a prompt or confirmation to the actions list,
   * from the bookmark form to the actions list or results it came from,
   * from the actions list to the results, and from the results it closes.
   */
  function back(): void {
    if (view.kind === "results" && picked.size > 0) {
      clearPicks();
      return;
    }
    if (view.kind === "prompt" || view.kind === "confirm") {
      if (view.actions) void showActions(view.item, view.actions);
      else showResults(view.item.id);
    } else if (view.kind === "pick") {
      finishPick(null);
    } else if (view.kind === "form") {
      clearForm();
      input.focus({ preventScroll: true });
      if (view.actions) void showActions(view.item, view.actions);
      else showResults(view.item.id);
    } else if (view.kind === "actions") {
      showResults(view.item.id);
    } else if (view.kind === "commands") {
      input.value = "";
      leaveCommands();
    } else if (keysReturn !== null && providerId === KEYS_PROVIDER_ID) {
      input.value = keysReturn;
      keysReturn = null;
      keysFirst = null;
      leaveCommands();
    } else if (live) {
      close();
    }
  }

  /**
   * Tells whether the results are the /keys shortcut sheet, which is read,
   * not chosen from: it has no selection and its rows cannot be opened.
   */
  function isSheet(): boolean {
    return view.kind === "results" && providerId === KEYS_PROVIDER_ID;
  }

  /**
   * Handles a key on the shortcut sheet: ↑↓ (and ⌃N/⌃P) scroll a few rows,
   * PgUp/PgDn a screen, and ↵ and ⌘K do nothing. Returns whether the key
   * was one of these.
   */
  function sheetKey(e: KeyboardEvent): boolean {
    const plain = !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey;
    const ctrlOnly = e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
    const down = (plain && e.key === "ArrowDown") || (ctrlOnly && keyMatches(e, { char: "n", code: "KeyN" }));
    const up = (plain && e.key === "ArrowUp") || (ctrlOnly && keyMatches(e, { char: "p", code: "KeyP" }));
    if (down || up) list.scrollBy({ top: (down ? 1 : -1) * SHEET_STEP_PX });
    else if (plain && (e.key === "PageDown" || e.key === "PageUp")) list.scrollBy({ top: (e.key === "PageDown" ? 1 : -1) * list.clientHeight * 0.9 });
    else if (!(e.key === "Enter" || isActionsChord(e))) return false;
    return true;
  }

  /**
   * Acts on a row: opens a result or the form an action row stands for,
   * picks a "/" command, or chooses an action or confirms.
   */
  function activate(index: number, e: KeyboardEvent | MouseEvent): void {
    if (isSheet()) return;
    if (view.kind === "results" && items[index]?.stack) toggleStack(index);
    else if (view.kind === "results" && items[index]?.actionId) void startRowAction(items[index], modeFromEvent(e, settings.openMode));
    else if (view.kind === "results") void openItem(index, modeFromEvent(e, settings.openMode));
    else if (view.kind === "commands") completeCommand(view.shown[index]);
    else if (view.kind === "actions" && view.shown[index]) void chooseAction(view.item, view.shown[index], view.actions, modeFromEvent(e, settings.openMode));
    else if (view.kind === "confirm") void submitAction();
    else if (view.kind === "pick") finishPick(view.shown[index]?.id ?? null);
  }

  /**
   * Hides the palette at once, waits for the host to open the result, then
   * tears down, so the fallback window is not closed mid-request. With
   * pages picked, it sends them all, so they open together.
   */
  async function openItem(index: number, mode: OpenMode): Promise<void> {
    const item = items[index];
    if (!item || item.actionId || item.stack || closed || !live) return;
    const target = picked.size > 0 && view.kind === "results" ? { ...item, bulk: [...picked.values()] } : item;
    root.hidden = true;
    try {
      await host.open(target, mode);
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
    unwatchEdges();
    window.removeEventListener("focus", onWindowFocus);
    window.removeEventListener("blur", syncFocusHint);
    root.remove();
    host.onClose();
  }

  input.addEventListener("input", () => {
    if (view.kind === "results") clearPicks();
    if (view.kind === "results" || view.kind === "commands") onQueryInput();
    else if (view.kind === "actions") renderActions();
    else if (view.kind === "pick") renderPick();
    else if (view.kind === "prompt") setStatus("");
  });

  input.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (isSettingsChord(e) && live) {
      e.preventDefault();
      menu.toggle();
      return;
    }
    if (menu.isOpen() && isLayoutChord(e) && live) {
      e.preventDefault();
      cycleRowLayout();
      menu.refresh();
      return;
    }
    if (menu.handleKey(e)) {
      e.preventDefault();
      return;
    }
    const ctrlOnly = e.ctrlKey && !e.metaKey && !e.altKey;
    const jump = commandForKey(e);
    if (jump) {
      e.preventDefault();
      e.stopPropagation();
      completeCommand(jump);
    } else if (isFavoriteChord(e) && live) {
      e.preventDefault();
      if (view.kind === "results" && items[selected]?.favoriteKey) void toggleFavorite(items[selected]);
      else if (view.kind === "actions" && view.item.favoriteKey) void toggleFavorite(view.item);
    } else if (isKeysChord(e) && live) {
      e.preventDefault();
      showKeys();
    } else if (isSheet() && sheetKey(e)) {
      e.preventDefault();
    } else if (isLayoutChord(e) && live) {
      e.preventDefault();
      cycleRowLayout();
    } else if (isActionsChord(e) && live) {
      e.preventDefault();
      if (view.kind === "results" && picked.size > 0) void showActions(bulkItem());
      else if (view.kind === "results" && items[selected] && !onActionRow() && !items[selected].stack) void showActions(items[selected]);
      else if (view.kind === "actions") showResults(view.item.id);
    } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && multiSelect && view.kind === "results") {
      e.preventDefault();
      pick(selected, true);
      select(selected + (e.key === "ArrowDown" ? 1 : -1));
      pick(selected, true);
    } else if (e.key === "ArrowDown" || (ctrlOnly && keyMatches(e, { char: "n", code: "KeyN" }))) {
      e.preventDefault();
      if (view.kind === "results" && selected >= items.length - NEAR_END_ROWS) loadMore();
      select(selected + 1);
    } else if ((e.key === "PageDown" || e.key === "PageUp") && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      pageStep(e.key === "PageDown" ? 1 : -1);
    } else if (e.key === "ArrowUp" || (ctrlOnly && keyMatches(e, { char: "p", code: "KeyP" }))) {
      e.preventDefault();
      select(selected - 1);
    } else if (e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey && (e.key === "ArrowRight" || e.key === "ArrowLeft") && view.kind === "results" && foldedItems.some((i) => i.stack)) {
      e.preventDefault();
      setAllStacks(e.key === "ArrowRight");
    } else if (e.key === "ArrowRight" && view.kind === "results" && items[selected]?.stack && caretAt(true) && !e.shiftKey) {
      e.preventDefault();
      toggleStack(selected, true);
    } else if (e.key === "ArrowLeft" && view.kind === "results" && (items[selected]?.stack || items[selected]?.inStack) && caretAt(false) && !e.shiftKey) {
      e.preventDefault();
      toggleStack(selected, false);
    } else if (e.key === "Tab" && !e.shiftKey && view.kind === "commands") {
      e.preventDefault();
      completeCommand(view.shown[selected]);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (view.kind === "prompt") void submitAction();
      else activate(selected, e);
    } else if (e.key === "Escape") {
      e.preventDefault();
      back();
    }
  });

  list.addEventListener("mousemove", (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>(".bp-row");
    if (row && Number(row.dataset.index) !== selected) select(Number(row.dataset.index));
  });

  list.addEventListener("mousedown", (e) => e.preventDefault());

  list.addEventListener("scroll", () => {
    if (nearEnd()) loadMore();
  });

  list.addEventListener("wheel", (e) => {
    if (e.deltaY > 0 && nearEnd()) loadMore();
  });

  list.addEventListener("click", (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>(".bp-row");
    if (!row) return;
    const index = Number(row.dataset.index);
    if (multiSelect && view.kind === "results" && (IS_MAC ? e.metaKey : e.ctrlKey) && !e.shiftKey) {
      pick(index);
      select(index);
    } else if (multiSelect && view.kind === "results" && e.shiftKey && !e.metaKey && !e.ctrlKey) {
      pickRange(index);
      select(index);
    } else {
      activate(index, e);
    }
  });

  list.addEventListener("auxclick", (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>(".bp-row");
    if (row && e.button === 1 && view.kind === "results") void openItem(Number(row.dataset.index), "newTab");
  });

  if (host.variant === "overlay") {
    root.addEventListener("mousedown", (e) => {
      if (e.target === root) close();
    });
  }

  setHints("results");
  if (live) {
    bar.addEventListener("click", () => input.focus({ preventScroll: true }));
    window.addEventListener("focus", onWindowFocus);
    window.addEventListener("blur", syncFocusHint);
    input.focus();
  }
  syncFocusHint();
  if (host.initialQuery) input.value = host.initialQuery;
  void runSearch();
  void host
    .commands?.()
    .then((list) => {
      commands = list;
      if (!closed && view.kind === "commands") showCommands();
    })
    .catch(() => {});

  /**
   * Moves to the next row layout: shows it at once, names it in the status
   * line for a moment, and saves Show details and Show info so the options
   * page and other tabs follow.
   */
  function cycleRowLayout(): void {
    const { change, label } = nextRowLayout(settings);
    applySettings({ ...settings, ...change });
    setStatus(label);
    window.setTimeout(() => {
      if (!closed && status.textContent === label) setStatus("");
    }, 1500);
    void saveSettings(change);
  }

  /**
   * Applies changed settings to the open palette, so theme, density and the
   * open-mode hints follow the options page without a reload.
   */
  function applySettings(next: Settings): void {
    settings = next;
    applySettingsTo(root, next);
    if (view.kind === "results") setHints("results");
  }

  /**
   * Switches the open palette to another query, such as "/tabs " from a
   * shortcut. Leaves any actions, prompt or confirm view first, restoring
   * the editable input and the results placeholder just like showResults
   * does, then searches. Returns false when that query is already showing.
   */
  function setQuery(query: string): boolean {
    if (closed || (view.kind === "results" && input.value === query)) return false;
    input.readOnly = false;
    input.value = query;
    leaveCommands();
    syncFocusHint();
    if (live) input.focus();
    return true;
  }

  return { destroy: close, applySettings, setQuery };
}
