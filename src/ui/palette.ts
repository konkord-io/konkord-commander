import { BUILTIN_PREFIXES, type CommandInfo } from "../shared/commands";
import { rankByFields, splitTerms } from "../shared/fuzzy";
import { el } from "../shared/dom";
import { IS_MAC, isPrimaryMod } from "../shared/platform";
import { formatShortcut } from "../shared/shortcut";
import { applySettingsTo, nextRowLayout, resolveOpenMode, saveSettings, type Settings } from "../shared/settings";
import type { ActionDef, FolderCrumb, InfoCard, Notice, OpenMode, ResultItem, SearchResponse } from "../shared/types";
import logoUrl from "./logo.png?inline";
import { createBookmarkForm, splitFolderPath, type BookmarkFormHandle } from "./bookmark-form";
import type { SettingsTab } from "../shared/settings-tabs";
import { ACTION_ICONS, iconForAction, type ActionIcon } from "../shared/action-icons";
import { type PickOption, type PickRequest } from "./form-field";
import { createExcludeForm, type ExcludeFormHandle } from "./exclude-form";
import { createStackForm, type StackFormHandle } from "./stack-form";
import { groupCounts } from "../shared/group-counts";
import { watchScrollEdges } from "./scroll-edges";
import { loadKeyboardLayout } from "./key-match";
import { formatChord, type PaletteKeyId } from "../shared/palette-keys";
import { createViewMenu, type MenuLink } from "./view-menu";
import { createNoticeCard, noticeContent, type NoticeContent, type NoticeTarget } from "./notice-card";
import { createStackState, stackBox, stackEnd } from "./palette-stacks";
import { createPicks } from "./palette-picks";
import { createSheet, isKeysProvider, keysView } from "./palette-sheet";
import { keyIntent, type KeyIntent } from "./palette-intent";
import { drawPickOutlines } from "./palette-outline";
import { escStep, hintsFor, rowKind as rowKindOf, type ViewKind } from "./palette-hints";

const ABOUT_PROVIDER_ID = "builtin:about";
const MOVE_FAVORITE_ACTION = "moveFavorite";
import { commandHeadLength, commandText, isCommandQuery, isEmptyQuery, splitCommand } from "../shared/query";

export interface PaletteHost {
  variant: "overlay" | "window" | "preview" | "demo";
  settings: Settings;
  initialQuery?: string;
  search(query: string, seq: number, limit?: number, folderId?: string): Promise<SearchResponse>;
  open(item: ResultItem, mode: OpenMode): Promise<void>;
  onClose(): void;
  openSettings?(tab?: SettingsTab): void;
  actions?(item: ResultItem): Promise<ActionDef[]>;
  runAction?(item: ResultItem, actionId: string, value?: string, mode?: OpenMode): Promise<string | void>;
  commands?(): Promise<CommandInfo[]>;
  notice?(): Promise<Notice | null>;
  dismissNotice?(id: string): Promise<void>;
}

export interface PaletteHandle {
  destroy(): void;
  applySettings(settings: Settings): void;
  setQuery(query: string): boolean;
}

type View =
  | { kind: "results" }
  | { kind: "commands"; shown: CommandInfo[] }
  | { kind: "actions"; item: ResultItem; actions: ActionDef[]; shown: ActionDef[]; asking?: ActionDef }
  | { kind: "prompt"; item: ResultItem; action: ActionDef; actions?: ActionDef[] }
  | { kind: "form"; item: ResultItem; action: ActionDef; actions?: ActionDef[]; form: BookmarkFormHandle | StackFormHandle | ExcludeFormHandle }
  | { kind: "pick"; request: PickRequest; shown: PickOption[]; form?: FormView; choice?: ChoiceOf };

type FormView = Extract<View, { kind: "form" }>;

interface ChoiceOf {
  item: ResultItem;
  action: ActionDef;
  actions?: ActionDef[];
}

const SVG_NS = "http://www.w3.org/2000/svg";
const FOCUS_HINT = "Click here to search";
const COPIED_CLOSE_MS = 600;
const LOADING_DELAY_MS = 180;
const SLOW_LOADING_MS = 2500;
const SLOW_LOADING_TEXT = "Still loading… The first search downloads the full repo list, which takes a moment for large orgs.";
const TYPE_LABELS: Record<CommandInfo["type"], string> = { bookmarks: "Bookmarks", github: "GitHub", custom: "Custom", tabs: "Built-in", history: "Built-in", settings: "Built-in", about: "Built-in", keys: "Built-in" };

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
 * Keeps each folder name of a path such as "Projects / Styx platform", and
 * each part of info such as "Group Launch · Tab 2 · just now", on one line
 * by joining its words with non-breaking spaces, so long info only wraps
 * between folders or between parts. The length stays the same, so
 * highlight positions still match.
 */
function keepFolderNamesWhole(text: string): string {
  return text
    .split(" / ")
    .map((folder) => folder.split(" · ").map((part) => part.replace(/ /g, "\u00a0")).join(" · "))
    .join(" / ");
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
 * the Actions group, never the site's favicon, a folder for a history
 * stack and a folder, or the line icon of a list such as Favorites; a
 * folder row with its own icon, such as a GitHub org, keeps that icon),
 * highlighted title, the details line under it (URL or description) and
 * the info on the right (folder, window, time, flags; on a stack only when
 * its ↵ opens its own row, before the count). A folder or list
 * ends with a › to show it can be entered. The Show details and Show info
 * settings hide the details and the info.
 */
function renderRow(item: ResultItem, index: number, expanded: boolean): HTMLLIElement {
  const li = baseRow(index, "bp-row");
  if (item.inStack) li.classList.add("bp-in-stack");
  let icon: HTMLElement;
  if (item.stack && !item.stack.opens) {
    icon = folderIcon(expanded, item.stack.color);
  } else if (item.folder && !item.lineIcon && !item.iconUrl) {
    icon = folderIcon(false);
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
    if (item.stack.opens && item.detail) {
      const detail = el("div", "bp-detail", item.detail);
      detail.title = item.detail;
      li.append(detail);
    }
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
  if (item.folder) {
    li.classList.add("bp-folder-row");
    const chevron = el("span", "bp-chevron", "›");
    chevron.setAttribute("aria-hidden", "true");
    li.append(chevron);
  }
  return li;
}

const PAGE_SIZE = 50;
const SHEET_STEP_PX = 96;
const NEAR_END_PX = 160;
const NEAR_END_ROWS = 3;
const FOLDER_PLUS_PATH = "M11 10v5M8.5 12.5h5";
const FOLDER_PATH = "M3 6.5A1.5 1.5 0 0 1 4.5 5h4l2 2h7A1.5 1.5 0 0 1 19 8.5v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 3 16.5z";
const FOLDER_OPEN_PATH =
  "M3 16.5v-10A1.5 1.5 0 0 1 4.5 5h4l2 2h6A1.5 1.5 0 0 1 18 8.5V10M3 16.5 5.4 11a1.5 1.5 0 0 1 1.4-1h12.4a1 1 0 0 1 .9 1.4l-2.3 5.6a1.5 1.5 0 0 1-1.4 1H4.5A1.5 1.5 0 0 1 3 16.5z";

/**
 * Draws the folder icon of a stack: closed while the stack is folded, open
 * while its rows are shown, in the tab group's colour when it has one.
 */
function folderIcon(open: boolean, color?: string, plus = false): HTMLElement {
  const box = el("span", "bp-icon bp-folder-icon");
  if (color) box.dataset.color = color;
  box.setAttribute("aria-hidden", "true");
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 22 22");
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", open ? FOLDER_OPEN_PATH : FOLDER_PATH);
  svg.append(path);
  if (plus) {
    const cross = document.createElementNS(SVG_NS, "path");
    cross.setAttribute("d", FOLDER_PLUS_PATH);
    svg.append(cross);
  }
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
 * Builds the row an action that asks first puts under itself in the ⌘K
 * menu, such as "Delete folder? This can't be undone.", with the keys
 * that answer it: ↵ Yes and esc No. It is not a row of its own to move
 * to; it stays with the action that asked.
 */
function renderAskRow(question: string, danger: boolean): HTMLLIElement {
  const li = el("li", `bp-ask${danger ? " bp-danger" : ""}`);
  li.setAttribute("role", "alert");
  const keys = el("span", "bp-ask-keys");
  for (const [key, label] of [["↵", "Yes"], ["esc", "No"]]) {
    const hint = el("span", "bp-hint");
    hint.append(el("kbd", "bp-kbd", key), document.createTextNode(label));
    keys.append(hint);
  }
  li.append(el("span", "bp-ask-text", question), keys);
  return li;
}

/**
 * Says what was copied: the text itself, or how many URLs when it holds
 * one per line, such as a stack's addresses.
 */
function copiedText(text: string): string {
  const lines = text.split("\n").filter(Boolean);
  return lines.length > 1 ? `Copied ${lines.length} URLs` : `Copied ${text}`;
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
 * Builds one row of a pick list, such as a bookmark folder: a folder icon
 * (with a plus for a folder still to be created), the option's name and,
 * under it, its detail (the folders above it), with the typed words
 * highlighted, and its note on the right when it has one (such as "Here
 * now"), shown whatever the folder-info setting says.
 */
function renderPickRow(option: PickOption, index: number, positions: number[][]): HTMLLIElement {
  const li = baseRow(index, "bp-row");
  const text = el("div", "bp-text");
  const title = el("div", "bp-title");
  renderHighlighted(title, option.title, positions[0] ?? []);
  const sub = el("div", "bp-sub");
  renderHighlighted(sub, option.detail ?? "", positions[1] ?? []);
  text.append(title, sub);
  li.append(folderIcon(false, undefined, option.newFolder), text);
  if (option.note) li.append(el("div", "bp-detail bp-pick-note", option.note));
  return li;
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
  return resolveOpenMode(base, { primary: isPrimaryMod(e, false), shift: e.shiftKey });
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
 * Mounts the Finder-style palette into a container (the body of the
 * extension frame that shows the overlay, of the fallback window, or the
 * options-page preview) and drives its views: search results, the ⌘K actions list for
 * the selected result, a text prompt for one-value actions, the bookmark
 * form for adding and editing bookmarks, the form for creating a history
 * stack, and a confirmation for
 * destructive actions. The overlay keeps the mouse wheel from scrolling
 * the page underneath; it only scrolls the palette's own list. The preview
 * variant never takes focus, opens results, shows actions or closes. The
 * demo variant (the website's front page) works like the overlay but never
 * takes focus or watches the window's focus, so a script can drive it with
 * key events on a page that keeps its own keyboard. The palette starts with
 * the host's
 * initial query, such as "/tabs ", and the returned setQuery switches to
 * another one, returning false when that query is already showing.
 */
export function createPalette(container: HTMLElement | ShadowRoot, host: PaletteHost): PaletteHandle {
  const live = host.variant !== "preview";
  const takesFocus = live && host.variant !== "demo";
  const mayFocus = host.variant !== "demo";

  /**
   * Moves focus to the search field. The website's demo never takes focus,
   * so a page that runs it keeps its own keyboard, and so does the real
   * palette when it is open over that page.
   */
  function focusInput(): void {
    if (mayFocus) input.focus({ preventScroll: true });
  }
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
  const crumbsBox = el("span", "bp-crumbs");
  crumbsBox.hidden = true;
  bar.append(searchIcon(), crumbsBox, input, formTitle, scope);

  const list = el("ul", "bp-results");
  list.id = "bp-results";
  list.setAttribute("role", "listbox");
  const unwatchEdges = watchScrollEdges(list, ".bp-group", ".bp-stack-box");
  const outlineResizes = new ResizeObserver(() => {
    if (picks.size > 0) drawPickOutlines(list);
  });
  outlineResizes.observe(list);
  const status = el("div", "bp-status");
  status.hidden = true;

  const footer = el("div", "bp-footer");
  const hintsBox = el("div", "bp-hints");
  footer.append(hintsBox);
  let settingsTab: SettingsTab | undefined;
  const menu = createViewMenu({
    keyLabel: (id) => keyLabel(id),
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
  footer.append(menu.button);

  const formHost = el("div", "bp-form-host");
  formHost.hidden = true;
  panel.append(bar, formHost, list, status, footer, menu.element);
  let notice: { id: string; content: NoticeContent; card: HTMLElement } | undefined;
  if (live && host.notice) {
    void host
      .notice()
      .then((found) => {
        if (found && !closed) showNotice(found);
      })
      .catch(() => {});
  }
  panel.addEventListener("mousedown", (e) => {
    const target = e.target as Node;
    if (!menu.element.contains(target) && !menu.button.contains(target)) menu.close();
  });
  root.append(panel);
  container.append(root);

  let view: View = { kind: "results" };
  let items: ResultItem[] = [];
  let foldedItems: ResultItem[] = [];
  const stacks = createStackState();
  const picks = createPicks();
  let multiSelect = false;
  let pickNoun: string | undefined;
  let pickMixedNoun: string | undefined;
  let picksMenu = false;
  let pickAnchor: string | null = null;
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
  const sheet = createSheet();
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
  let folder: { id: string; command: string } | undefined;
  let crumbs: FolderCrumb[] = [];
  let sourceTop: string | undefined;
  let entering: { id: string; title: string; text: string; placeholder?: string } | undefined;
  let reselectListed = false;
  let lockedHead = "";
  let reorderable = false;
  let movedId: string | null = null;

  /**
   * Gives the whole query of the results view: the command shown in
   * front of the folder chips (lockedHead, such as "/w ") followed by what
   * the search field holds. Without folder chips after a command, it is
   * just the search field.
   */
  function query(): string {
    return lockedHead + input.value;
  }

  /**
   * Puts a whole query, or the text of another view such as an action
   * filter, into the search field, first giving back the command that was
   * shown in front of the folder chips, so the field holds all of it.
   */
  function setInput(value: string): void {
    lockedHead = "";
    input.value = value;
  }

  /**
   * Tells whether the selected result is an action row, such as "Create
   * new bookmark", which ↵ opens as a form and which has no ⌘K menu.
   */
  function onActionRow(): boolean {
    return view.kind === "results" && !!items[selected]?.actionId;
  }

  /**
   * Names the kind of the selected result for the footer hints (see
   * rowKind in palette-hints).
   */
  function rowKind(): string {
    const inResults = view.kind === "results";
    return rowKindOf(inResults ? items[selected] : undefined, inResults ? picks.size : 0, stacks.isOpen);
  }

  /**
   * Tells whether a row can be picked now: a result in a source that lets
   * you pick several, while the results view shows, that is no action row,
   * no list (such as All favorites) and not marked as one that cannot be
   * picked (such as the Bookmarks bar).
   */
  function pickable(item: ResultItem | undefined): item is ResultItem {
    return multiSelect && view.kind === "results" && !!item && !item.actionId && !item.list && !item.noPick;
  }

  /**
   * Names what the picked rows are counted as: the source's noun (such as
   * "tab" or "bookmark"), or its noun for a mix once a folder is picked
   * (such as "item" in a bookmark search).
   */
  function currentPickNoun(): string | undefined {
    return pickMixedNoun && picks.pages().some((p) => p.folder) ? pickMixedNoun : pickNoun;
  }

  /**
   * Picks or unpicks the row at index (a stack picks all its pages), when
   * the source lets you pick several results, and redraws the marks.
   */
  function pick(index: number, on?: boolean): void {
    const item = items[index];
    if (!pickable(item)) return;
    picks.toggle(item, on);
    syncPicks();
  }

  /**
   * Remembers the selected row as where a ⇧ range starts: the row last
   * ⌘clicked or reached with the keys without ⇧, not one the mouse only
   * passed over on its way to a ⇧click. Ends the previous range, so its
   * rows stay picked.
   */
  function anchorHere(): void {
    pickAnchor = items[selected]?.id ?? null;
    picks.endSpan();
  }

  /**
   * Tells whether the anchor (see anchorHere) is a row in the list.
   */
  function hasAnchor(): boolean {
    return pickAnchor !== null && items.some((i) => i.id === pickAnchor);
  }

  /**
   * Makes the rows from the anchor (see anchorHere, or else the selected
   * row) to index the picked range, for ⇧↑↓ and ⇧click. It replaces the
   * range picked since the anchor was set, so moving back toward the
   * anchor unpicks rows, like selecting with ⇧ in a file list.
   */
  function pickRange(index: number): void {
    const anchor = pickAnchor === null ? -1 : items.findIndex((i) => i.id === pickAnchor);
    const start = anchor >= 0 ? anchor : selected;
    const [from, to] = start <= index ? [start, index] : [index, start];
    picks.span(items.slice(from, to + 1).filter(pickable));
    syncPicks();
  }

  /**
   * Forgets the picked results.
   */
  function clearPicks(): void {
    if (picks.size === 0) return;
    picks.clear();
    syncPicks();
  }

  /**
   * Tells whether ↵ (or a click) on a row shows the ⌘K actions for the
   * picked rows instead of opening them: in a source whose ↵ does
   * something of its own (enterLabel), such as /tabs switching to one tab,
   * which cannot be done to several, or one that asks for it (a bookmark
   * search, where folders can be picked too).
   */
  function picksToActions(): boolean {
    return multiSelect && (!!enterLabel || picksMenu);
  }

  /**
   * Marks the picked rows in the list, draws the moving dotted outline
   * around each run of them, and updates the footer hints.
   */
  function syncPicks(): void {
    for (const row of list.querySelectorAll<HTMLElement>(".bp-row")) {
      const item = items[Number(row.dataset.index)];
      const on = !!item && picks.size > 0 && picks.has(item);
      row.classList.toggle("bp-picked", on);
      row.setAttribute("aria-checked", String(on));
    }
    drawPickOutlines(list);
    if (view.kind === "results") setHints("results");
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
    if (!stacks.toggle(row, open)) return;
    items = stacks.expand(foldedItems);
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
    stacks.setAll(foldedItems, open);
    items = stacks.expand(foldedItems);
    reselectId = !open && current?.inStack ? current.inStack : (current?.id ?? null);
    renderResults();
    setHints("results");
  }

  /**
   * Names the keys of a palette shortcut for this platform, such as "⌘B".
   */
  function keyLabel(id: PaletteKeyId): string {
    return formatChord(settings.paletteKeys[id], IS_MAC);
  }

  /**
   * Names the command a query starts with ("w" for "/w prod"), or "" for
   * the bookmark search without a command.
   */
  function commandOf(query: string): string {
    return splitCommand(query, settings.commandPrefix)?.name ?? "";
  }

  /**
   * Keeps only the command at the start of a query, with its space ("/w "
   * for "/w prod"), or nothing for a query without a command.
   */
  function commandHead(query: string): string {
    return query.slice(0, commandHeadLength(query, settings.commandPrefix));
  }

  /**
   * Tells whether the results show the inside of a folder, below the top
   * level of the source: a bookmark folder, or a list such as Favorites,
   * which is entered the same way in every source that has it.
   */
  function inFolder(): boolean {
    return !!folder && crumbs.length > 0;
  }

  /**
   * Names the level above the folder you are in, for the ⌫ hint: the
   * folder above it, or the top level ("all bookmarks", or the command's
   * name).
   */
  function upLabel(): string {
    const parent = crumbs.at(-2);
    if (parent) return parent.title;
    return topLabel();
  }

  /**
   * Names the top level a command or the bookmark search goes back to from
   * inside its folders and lists: the source's own name for it (such as
   * "all repos" in a GitHub command), the command's name, or "all
   * bookmarks".
   */
  function topLabel(): string {
    if (sourceTop) return sourceTop;
    return commandOf(query()) ? providerLabel : "all bookmarks";
  }

  /**
   * Shows the path of the folder or list you are in as chips in the
   * search field, while the results show. After a command, such as /w, the
   * chips go after it ("/w [Acme Platform] › …"): the command moves out of
   * the field into lockedHead and is drawn in front of the chips, and it
   * goes back into the field when the chips go away.
   */
  function renderCrumbs(): void {
    const show = crumbs.length > 0 && view.kind === "results";
    const head = show ? lockedHead || commandHead(input.value) : "";
    if (head && !lockedHead) {
      const caret = input.selectionStart ?? input.value.length;
      lockedHead = head;
      input.value = input.value.slice(head.length);
      const at = Math.max(0, caret - head.length);
      input.setSelectionRange(at, at);
    } else if (!show && lockedHead) {
      const caret = input.selectionStart ?? input.value.length;
      const head = lockedHead;
      setInput(head + input.value);
      input.setSelectionRange(caret + head.length, caret + head.length);
    }
    crumbsBox.textContent = "";
    if (lockedHead) crumbsBox.append(el("span", "bp-crumb-command", lockedHead.trim()));
    for (const crumb of crumbs) crumbsBox.append(el("span", "bp-crumb", crumb.title), el("span", "bp-crumb-sep", "›"));
    crumbsBox.hidden = !show;
  }

  /**
   * Searches again inside a folder or list (or at the top level, with
   * none), clearing what was typed after the command, and selects the row
   * with the given id once the results are back, preferring the row in
   * the folder's own listing when listed is set. row is the folder row
   * entered, whose loading text (such as "Loading acme's repos…") shows
   * with its chip while its contents take a moment to arrive.
   */
  function browseFolder(id: string | undefined, reselect?: string, listed = false, row?: ResultItem): void {
    folder = id ? { id, command: commandOf(query()) } : undefined;
    entering = id && row?.folderKeys?.loadingText ? { id, title: row.title, text: row.folderKeys.loadingText, placeholder: row.folderKeys.placeholder } : undefined;
    setInput(commandHead(query()));
    renderCrumbs();
    pageLimit = PAGE_SIZE;
    clearPicks();
    reselectId = reselect ?? null;
    reselectListed = listed;
    void runSearch();
  }

  /**
   * Enters a folder or list: ↵ or → on a folder row (a bookmark folder,
   * or a row such as Favorites or All recents), or ⌥→ and "Go to folder"
   * on a bookmark, which then is selected in its folder.
   */
  function enterFolder(id: string, bookmarkId?: string): void {
    const row = bookmarkId ? undefined : items.find((i) => i.id === id && i.folder);
    browseFolder(id, bookmarkId, !!bookmarkId, row);
  }

  /**
   * Shows that a folder entered is still loading, such as a GitHub org
   * whose repos are not downloaded yet: its chip goes in the search
   * field at once, with the placeholder it will have inside, and its
   * loading text takes the place of the rows, so ⌫ and esc can already
   * step back out.
   */
  function showEntering(at: { id: string; title: string; text: string; placeholder?: string }): void {
    if (crumbs.at(-1)?.id !== at.id) crumbs = [...crumbs, { id: at.id, title: at.title }];
    if (at.placeholder) placeholder = at.placeholder;
    syncFocusHint();
    items = [];
    list.textContent = "";
    list.hidden = true;
    setHints("results");
    setStatus(at.text);
  }

  /**
   * Goes up one folder (⌫ with nothing typed, or ←), selecting the folder
   * you left.
   */
  function goUp(): void {
    const leaving = crumbs.at(-1);
    if (!leaving) return;
    browseFolder(crumbs.at(-2)?.id, leaving.id);
  }

  /**
   * Switches the palette to a built-in command, such as /about, with
   * nothing typed after it.
   */
  function showCommand(prefix: string): void {
    if (view.kind === "form") clearForm();
    input.readOnly = false;
    setInput(`${commandText(settings.commandPrefix, prefix)} `);
    leaveCommands();
    focusInput();
  }

  /**
   * Opens one of the gear menu's links (feedback, manual or changelog) in
   * a new tab through /about, which knows their addresses, and closes the
   * palette.
   */
  async function openLink(link: MenuLink): Promise<void> {
    if (closed) return;
    await handOff(() => host.open({ id: link, providerId: ABOUT_PROVIDER_ID, title: "", subtitle: "", titleMatches: [], subtitleMatches: [], detailMatches: [] }, "newTab"));
  }

  /**
   * Hides the palette at once, waits for the host to finish what it hands
   * off (opening a page or running an open action), then tears down, so the
   * fallback window is not closed mid-request. When the host refuses, such
   * as a history page that is no longer in history, the palette comes back
   * and shows why instead of closing.
   */
  async function handOff(work: () => Promise<unknown>): Promise<void> {
    root.hidden = true;
    try {
      await work();
    } catch (err) {
      if (closed) return;
      root.hidden = false;
      setStatus((err as Error).message, true);
      return;
    }
    close();
  }

  /**
   * Runs an action through the host while busy, showing an optional
   * pending status first, then goes back to the results with the message
   * the host returned, selecting reselect; or shows the error and stays.
   * clearPicks forgets the picked pages once a bulk action succeeded, and
   * beforeShow runs just before the results come back (unless the palette
   * closed meanwhile). Callers check busy and host.runAction first.
   */
  async function runThenShowResults(
    work: () => Promise<string | void>,
    reselect: string | undefined,
    options: { pending?: string; clearPicks?: boolean; beforeShow?: () => void } = {},
  ): Promise<void> {
    busy = true;
    if (options.pending) setStatus(options.pending);
    try {
      const message = await work();
      if (options.clearPicks) picks.clear();
      if (!closed) {
        options.beforeShow?.();
        showResults(reselect, message || undefined);
      }
    } catch (err) {
      setStatus((err as Error).message, true);
    } finally {
      busy = false;
    }
  }

  /**
   * Shows the shortcut list (⌘I or Keyboard shortcuts in the gear menu), with
   * the shortcuts for the current view first. esc then brings back what
   * was typed before.
   */
  function showKeys(): void {
    sheet.open(keysView(view.kind, providerId), query(), isKeysProvider(providerId));
    if (view.kind === "form") clearForm();
    input.readOnly = false;
    setInput(`${commandText(settings.commandPrefix, BUILTIN_PREFIXES[4])} `);
    leaveCommands();
    focusInput();
  }

  /**
   * Tells whether the caret sits at the end of the search field, or at the
   * start of what was typed after the command (such as right after
   * "/history "), with nothing selected, so ← and → can fold and expand
   * stacks without taking over moving the caret.
   */
  function caretAt(end: boolean): boolean {
    const start = lockedHead ? 0 : commandHeadLength(input.value, settings.commandPrefix);
    const pos = input.selectionStart;
    if (pos === null || pos !== input.selectionEnd) return false;
    return end ? pos === input.value.length : pos <= start;
  }

  /**
   * Puts the welcome or update card the background handed out between the
   * search field and the results, and shows or hides it for the current
   * view.
   */
  function showNotice(found: Notice): void {
    const content = noticeContent(found, !!host.openSettings);
    const card = createNoticeCard(content, actionIcon, (target) => runNotice(target), () => dismissNotice());
    notice = { id: found.id, content, card };
    panel.insertBefore(card, formHost);
    syncNotice();
  }

  /**
   * Tells whether the notice card belongs on screen now: only on the
   * palette's own start, the results view with nothing typed and outside
   * bookmark folders, so typing a search hides it and clearing the field
   * brings it back.
   */
  function noticeShows(): boolean {
    return !!notice && view.kind === "results" && query() === "" && !inFolder();
  }

  /**
   * Shows or hides the notice card for the current view.
   */
  function syncNotice(): void {
    if (notice) notice.card.hidden = !noticeShows();
  }

  /**
   * Retires the notice card for good on every computer (the background
   * keeps the dismissal in sync storage) and takes it away.
   */
  function dismissNotice(): void {
    if (!notice) return;
    const { id, card } = notice;
    notice = undefined;
    card.remove();
    void host.dismissNotice?.(id).catch(() => {});
  }

  /**
   * Runs one of the notice card's buttons, which also retires the card:
   * Settings opens the options page and closes the palette, the manual and
   * the changelog open in a new tab.
   */
  function runNotice(target: NoticeTarget): void {
    dismissNotice();
    if (target === "settings") {
      host.openSettings?.();
      close();
    } else {
      void openLink(target);
    }
  }

  /**
   * Shows the key hints for the current view in the footer. Results show
   * the open-mode keys, unless the source has its own ↵ action (such as
   * /tabs switching to a tab), which then is the only ↵ hint. An action
   * row shows only ↵ and esc, since it opens a form and has no actions. A
   * history stack, a tab group and a bookmark folder show what ↵ does to
   * them (expand, fold or enter) and their ⌘K actions. confirmHint names
   * what ↵ does in a pick list.
   */
  function setHints(kind: ViewKind, confirmHint = "Confirm"): void {
    syncNotice();
    hintsBox.textContent = "";
    hintsForRow = rowKind();
    renderCrumbs();
    const nav = inFolder() ? { folderUp: upLabel(), folderTop: topLabel() } : {};
    const row = kind === "results" ? items[selected] : undefined;
    const keys = hintsFor({
      kind,
      confirmHint,
      sheet: isKeysProvider(providerId),
      keysBack: sheet.canReturn,
      picked: picks.size,
      pickNoun: currentPickNoun(),
      picksToActions: picksToActions(),
      pickBack: view.kind === "pick" && view.choice ? "Back" : undefined,
      row: hintsForRow,
      folderKeys: row?.folder ? row.folderKeys : undefined,
      enterLabel,
      noActions: !!row?.noActions,
      typed: !isEmptyQuery(query(), settings.commandPrefix),
      reorder: reorderable,
      openMode: settings.openMode,
      actionsKey: keyLabel("actions"),
      formHints: kind === "form" && view.kind === "form" && "hints" in view.form ? view.form.hints() : undefined,
      stackForm: view.kind === "form" && !!view.action.stackForm,
      ...nav,
    });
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
    const away = takesFocus && !document.hasFocus();
    root.classList.toggle("bp-away", away);
    if (view.kind === "results") input.placeholder = away ? FOCUS_HINT : placeholder;
  }

  /**
   * Moves the caret into the search field as soon as the page regains focus,
   * whether by a click, Tab or F6, then clears the hint.
   */
  function onWindowFocus(): void {
    if (closed) return;
    focusInput();
    syncFocusHint();
  }

  /**
   * Counts the rows the current view shows, for wrapping the selection.
   */
  function rowCount(): number {
    if (view.kind === "results") return items.length;
    if (view.kind === "commands" || view.kind === "actions" || view.kind === "pick") return view.shown.length;
    return 0;
  }

  /**
   * Moves the selection highlight to a row and scrolls it into view. In
   * the results, which can grow as you scroll, it stops at the first and
   * last row; the shorter lists (actions, commands) wrap around. With
   * reveal false (the mouse hovering a row) the list stays where it is, so
   * a half-hidden row the pointer passes over on its way to the footer
   * does not scroll the list under it.
   */
  function select(index: number, reveal = true): void {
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
      if (reveal) {
        const header = row.previousElementSibling;
        if (header instanceof HTMLElement && header.classList.contains("bp-group")) revealInList(list, header);
        revealInList(list, row);
      }
      input.setAttribute("aria-activedescendant", row.id);
    }
    if (view.kind === "results" && rowKind() !== hintsForRow) setHints("results");
    if (view.kind === "pick") syncPickHints();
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
    if (picks.size > 0) syncPicks();
    list.hidden = items.length === 0;
    const why = message ?? (emptyText && isEmptyQuery(query(), settings.commandPrefix) ? emptyText : "No matches");
    setStatus(items.length === 0 ? (flashStatus ? `${flashStatus}. ${why}` : why) : (flashStatus ?? ""));
    flashStatus = null;
    if (keepScroll) list.scrollTop = top;
    keepScroll = false;
    const listedAt = reselectId && reselectListed ? items.findIndex((i) => i.id === reselectId && i.listed) : -1;
    const keep = listedAt >= 0 ? listedAt : reselectId ? items.findIndex((i) => i.id === reselectId) : -1;
    reselectId = null;
    reselectListed = false;
    select(keep >= 0 ? keep : 0);
    if (movedId && items[selected]?.id === movedId) list.querySelector(".bp-row[aria-selected=true]")?.classList.add("bp-moved");
    movedId = null;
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
        const header = el("li", "bp-group");
        header.append(el("span", "bp-group-name", item.group));
        header.setAttribute("role", "presentation");
        list.append(header);
      }
      group = item.group;
      const row = renderRow(item, i, stacks.isOpen(item));
      if (box) {
        box.rows.append(row);
      } else if (item.stack && stacks.isOpen(item)) {
        const { card, rows } = stackBox(item, row);
        list.append(card);
        box = { stack: item, rows };
      } else {
        list.append(row);
      }
    }
    closeBox();
    syncGroupCounts();
  }

  /**
   * Puts the count badge on every group header from the rows now listed:
   * rows in the group, or the whole size the source gave for a capped
   * group, with a plus while the source still has more to load. The
   * Actions header gets none.
   */
  function syncGroupCounts(): void {
    const headers = list.querySelectorAll<HTMLElement>(":scope > .bp-group");
    groupCounts(items, more).forEach((count, i) => {
      const header = headers[i];
      if (!header) return;
      const badge = header.querySelector<HTMLElement>(".bp-stack-count");
      if (count.text === null) {
        badge?.remove();
      } else if (badge) {
        if (badge.textContent !== count.text) badge.textContent = count.text;
      } else {
        header.append(el("span", "bp-stack-count", count.text));
      }
    });
  }

  /**
   * Describes what a result row shows, to tell whether a row already drawn
   * can stay as it is when more results arrive.
   */
  function rowKey(item: ResultItem): string {
    return [item.id, item.title, item.subtitle, item.detail ?? "", item.favorite ? 1 : 0, item.stack?.count ?? "", stacks.isOpen(item) ? 1 : 0, item.group ?? ""].join("\u0000");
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
   * still showing, with the bookmark folder it was searched in as chips in
   * the search field (none means the top level, which also forgets the
   * folder entered). When it only adds rows after the ones already shown,
   * as loading more does, just the new rows are added, so nothing flickers.
   */
  function onResults(response: SearchResponse): void {
    const before = items;
    providerId = response.providerId;
    root.classList.toggle("bp-sheet", isKeysProvider(providerId));
    foldedItems = isKeysProvider(providerId) ? sheet.order(response.items) : response.items;
    items = stacks.expand(foldedItems);
    providerLabel = response.providerLabel;
    placeholder = response.placeholder;
    emptyText = response.emptyText;
    message = response.message;
    card = response.card;
    multiSelect = !!response.multiSelect;
    pickNoun = response.pickNoun;
    pickMixedNoun = response.pickMixedNoun;
    picksMenu = !!response.picksToActions;
    more = !!response.more;
    crumbs = response.folder ?? [];
    sourceTop = response.topLabel;
    entering = undefined;
    reorderable = !!response.reorderable;
    if (crumbs.length === 0) folder = undefined;
    if (!multiSelect) picks.clear();
    enterLabel = response.enterLabel;
    if (view.kind !== "results") return;
    setHints("results");
    scope.textContent = providerLabel;
    syncFocusHint();
    const appended =
      keepScroll && before.length > 0 && items.length >= before.length && before.every((item, i) => rowKey(item) === rowKey(items[i]));
    if (!appended) {
      pickAnchor = null;
      picks.endSpan();
      renderResults();
      return;
    }
    keepScroll = false;
    reselectId = null;
    showLoadingRow(false);
    appendRows(before.length);
    trimLongDetails(list, items);
    if (picks.size > 0) syncPicks();
  }

  /**
   * Sends the current input to the background, inside the bookmark folder
   * entered unless the command changed since, and renders the reply if no
   * newer search has started in the meantime. Shows "Loading…" when the
   * answer takes a moment, such as the first download of a GitHub org's
   * repos, and shows errors in place of the results. A folder entered
   * that takes a moment shows its own loading text instead (see
   * showEntering).
   */
  async function runSearch(text = query()): Promise<void> {
    const mine = ++seq;
    const limit = pageLimit;
    if (folder && folder.command !== commandOf(text)) folder = undefined;
    clearTimeout(loadingTimer);
    loadingTimer = setTimeout(() => {
      if (mine !== seq || view.kind !== "results" || loadingMore) return;
      if (entering) {
        showEntering(entering);
        return;
      }
      setStatus("Loading…");
      loadingTimer = setTimeout(() => {
        if (mine === seq && view.kind === "results") setStatus(SLOW_LOADING_TEXT);
      }, SLOW_LOADING_MS);
    }, LOADING_DELAY_MS);
    try {
      const response = await host.search(text, mine, limit, folder?.id);
      if (!closed && response && response.seq === seq) onResults(response);
    } catch (err) {
      if (!closed && mine === seq && view.kind === "results") {
        const prefix = splitCommand(text, settings.commandPrefix)?.name;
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
   * Fills in a command's prefix ("/gha ") and starts searching with it.
   */
  function completeCommand(cmd: CommandInfo | undefined): void {
    if (!cmd) return;
    setInput(`${commandText(settings.commandPrefix, cmd.prefix)} `);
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
    if (isCommandQuery(query(), settings.commandPrefix) && host.commands) showCommands();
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
    setInput(savedQuery);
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
    view.asking = undefined;
    list.textContent = "";
    rows.forEach((r, i) => list.append(renderActionRow(r.item.label, i, r.positions[0] ?? [], r.item.danger, r.item.shortcut, iconForAction(r.item))));
    list.hidden = rows.length === 0;
    setStatus(rows.length === 0 ? "No matching actions" : "");
    select(0);
  }

  /**
   * Asks inside the ⌘K menu before running an action that asks first (a
   * destructive one, or Open all with many pages): the question goes in a
   * row right under the action, which stays selected; ↵ then runs it and
   * esc takes the question away. Asking again for the same action runs it.
   */
  function askFirst(action: ActionDef): void {
    if (view.kind !== "actions" || !action.ask) return;
    const index = view.shown.indexOf(action);
    const row = list.querySelector<HTMLElement>(`.bp-row[data-index="${index}"]`);
    if (index < 0 || !row) return;
    list.querySelector(".bp-ask")?.remove();
    view.asking = action;
    select(index);
    const ask = renderAskRow(action.ask, !!action.danger);
    row.after(ask);
    revealInList(list, ask);
  }

  /**
   * Takes the question of an action that asks first away again (esc, or
   * No), leaving the menu as it was with that action selected.
   */
  function dropAsk(): void {
    if (view.kind !== "actions" || !view.asking) return;
    view.asking = undefined;
    list.querySelector(".bp-ask")?.remove();
  }

  /**
   * Picks an action in the ⌘K menu (↵ or a click): one that asks first
   * shows its question, and runs once the question is answered with ↵ or
   * a click on it; any other runs at once (see chooseAction).
   */
  function pickAction(action: ActionDef | undefined, e: KeyboardEvent | MouseEvent): void {
    if (view.kind !== "actions" || !action) return;
    if (action.ask && view.asking !== action) {
      askFirst(action);
      return;
    }
    void chooseAction(view.item, action, view.actions, modeFromEvent(e, settings.openMode));
  }

  /**
   * Opens the ⌘K actions menu for the selected result, asking its provider
   * what can be done to it, under the row's own menu title when it has one
   * (such as "Pages for “acme”" on a GitHub org).
   */
  async function showActions(item: ResultItem, known?: ActionDef[]): Promise<void> {
    if (!host.actions) return;
    if (view.kind === "results") savedQuery = query();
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
    setInput("");
    input.placeholder = item.folderKeys?.actionsTitle ?? `Actions for “${item.title}”`;
    scope.textContent = "Actions";
    setHints("actions");
    renderActions();
    focusInput();
  }

  /**
   * Starts an action for a result, from the ⌘K menu (actions is that menu,
   * for going back to it) or from an action row in the results: prompts
   * and forms get their own view, Copy runs straight away,
   * flashes "Copied" and closes, Open hands off and closes, and Run does its
   * work while showing its busy label, then returns to the results with the
   * same query and shows the message the provider returned, if any.
   * Go to folder goes back to the results inside the bookmark's folder,
   * with the bookmark selected. Choose folder lists the folders to pick
   * one from (see showFolderChoice).
   */
  async function chooseAction(item: ResultItem, action: ActionDef, actions: ActionDef[] | undefined, mode: OpenMode = "current"): Promise<void> {
    if (action.kind === "chooseFolder") {
      showFolderChoice({ item, action, actions });
      return;
    }
    if (action.kind === "folder") {
      if (!action.folderId) return;
      folder = { id: action.folderId, command: commandOf(savedQuery) };
      savedQuery = commandHead(savedQuery);
      reselectListed = true;
      showResults(item.id);
      return;
    }
    if (action.kind === "run") {
      if (!host.runAction || busy) return;
      await runThenShowResults(() => host.runAction!(item, action.id), item.id, { pending: action.busyLabel ?? "Working…", clearPicks: !!item.bulk });
      return;
    }
    if (action.kind === "open") {
      if (!host.runAction || !live) return;
      await handOff(() => host.runAction!(item, action.id, undefined, mode));
      return;
    }
    if (action.kind === "copy") {
      try {
        await copyText(action.text ?? "", root);
        scope.textContent = "Copied";
        setStatus(copiedText(action.text ?? ""));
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
      setInput(action.initialValue ?? "");
      input.placeholder = action.placeholder ?? "";
      scope.textContent = action.label;
      setHints("prompt");
      setStatus("");
      focusInput();
      input.select();
      return;
    }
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
    setInput("");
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
    if (mayFocus) form.focus();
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
    openPick(request);
  }

  /**
   * Lists the folders an action such as Move 3 bookmarks to a folder… can
   * go to, as a pick list: each folder's name with the folders above it
   * ("Top level" for those at the top), the folder the picked rows are in
   * now marked "Here now", filtered by what is typed. ↵ or a click runs
   * the action with that folder; a refusal (such as moving a folder into
   * itself) shows under the list and the list stays; esc goes back to the
   * ⌘K menu.
   */
  function showFolderChoice(choice: ChoiceOf): void {
    const { action } = choice;
    const request: PickRequest = {
      placeholder: action.placeholder ?? "Search folders",
      tag: action.confirmLabel ?? "Folder",
      enterLabel: action.confirmHint ?? "Choose",
      options: (action.folders ?? []).map((f) => {
        const { name, parent } = splitFolderPath(f.path);
        return { id: f.id, title: name, detail: parent || "Top level", ...(f.id === action.folderId ? { note: "Here now" } : {}) };
      }),
      onChosen: () => undefined,
    };
    clearForm();
    view = { kind: "pick", request, shown: request.options, choice };
    openPick(request);
  }

  /**
   * Turns the search bar into the pick list's filter, with the request's
   * placeholder and tag, and lists the options with the current one
   * selected.
   */
  function openPick(request: PickRequest): void {
    formHost.hidden = true;
    bar.classList.remove("bp-search-form");
    input.readOnly = false;
    setInput("");
    input.placeholder = request.placeholder;
    scope.textContent = request.tag;
    focusInput();
    renderPick(request.selectedId);
  }

  /**
   * Lists the pick options that match what is typed, best first, with the
   * request's extra row for what is typed (such as New folder "Clients"),
   * first or last as it asks, and selects the current option (before
   * anything is typed) or the first row.
   */
  function renderPick(selectedId?: string): void {
    if (view.kind !== "pick") return;
    const terms = splitTerms(input.value);
    const matches = terms.length
      ? rankByFields(view.request.options, terms, (o) => [
          { text: o.title, weight: 1 },
          { text: o.detail ?? "", weight: 0.5 },
        ])
      : view.request.options.map((item) => ({ item, positions: [[], []] }));
    const extra = terms.length ? (view.request.extra?.(input.value) ?? null) : null;
    const extraRow = extra ? [{ item: extra.option, positions: [[], []] }] : [];
    const rows = extra?.first ? [...extraRow, ...matches] : [...matches, ...extraRow];
    view.shown = rows.map((r) => r.item);
    list.textContent = "";
    rows.forEach((r, i) => list.append(renderPickRow(r.item, i, r.positions)));
    list.hidden = rows.length === 0;
    setStatus(rows.length === 0 ? "Nothing matches" : "");
    const at = selectedId ? view.shown.findIndex((o) => o.id === selectedId) : -1;
    select(Math.max(0, at));
    if (rows.length === 0) syncPickHints();
  }

  /**
   * Shows the pick list's footer hints, naming what ↵ does on the selected
   * row: the request's label, or the row's own (Create folder).
   */
  function syncPickHints(): void {
    if (view.kind !== "pick") return;
    setHints("pick", view.shown[selected]?.enterLabel ?? view.request.enterLabel);
  }

  /**
   * Leaves the pick list and returns to its form as it was, telling the
   * form which option was picked, or null when esc went back.
   */
  function finishPick(id: string | null): void {
    if (view.kind !== "pick") return;
    if (view.choice) {
      void finishChoice(view.choice, id);
      return;
    }
    const { request, form } = view;
    if (!form) return;
    view = form;
    list.textContent = "";
    list.hidden = true;
    setStatus("");
    setInput("");
    input.readOnly = true;
    bar.classList.add("bp-search-form");
    scope.textContent = providerLabel;
    formHost.hidden = false;
    setHints("form");
    request.onChosen(id);
  }

  /**
   * Ends a folder choice (see showFolderChoice): runs its action with the
   * folder picked, then shows the results again with the picks cleared,
   * or shows why it could not and stays in the list; without a folder
   * (esc) it goes back to the ⌘K menu, or to the results.
   */
  async function finishChoice(choice: ChoiceOf, id: string | null): Promise<void> {
    const { item, action, actions } = choice;
    if (id === null) {
      if (actions) void showActions(item, actions);
      else showResults(item.id);
      return;
    }
    if (busy || !host.runAction) return;
    await runThenShowResults(() => host.runAction!(item, action.id, id), action.removesItem ? undefined : item.id, {
      pending: action.busyLabel ?? "Working…",
      clearPicks: !!item.bulk,
    });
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
    await runThenShowResults(() => host.runAction!(item, action.id, JSON.stringify(form.value())), item.id, {
      pending: "Saving…",
      beforeShow: () => {
        clearForm();
        focusInput();
      },
    });
  }

  /**
   * Marks or unmarks a result as a favorite (⌘⇧S), then searches again so
   * it moves in or out of the Favorites group and stays selected, and says
   * which it was.
   */
  async function toggleFavorite(item: ResultItem): Promise<void> {
    if (busy || !host.runAction) return;
    if (view.kind === "results") savedQuery = query();
    await runThenShowResults(() => host.runAction!(item, "favorite"), item.id, { beforeShow: () => focusInput() });
  }

  /**
   * Moves the selected row one place up or down in your order (⌥↑ and
   * ⌥↓ inside All favorites), to where the row next to it is, then lists
   * again with the moved row still selected and briefly marked. Does
   * nothing at the ends of the list or while busy.
   */
  async function moveInOrder(direction: 1 | -1): Promise<void> {
    const item = items[selected];
    const other = items[selected + direction];
    if (busy || !host.runAction || !reorderable || !item?.favoriteKey || !other?.favoriteKey || item.favoriteKey === other.favoriteKey) return;
    busy = true;
    try {
      await host.runAction(item, MOVE_FAVORITE_ACTION, other.favoriteKey);
      if (closed) return;
      reselectId = item.id;
      reselectListed = true;
      keepScroll = true;
      movedId = item.id;
      await runSearch();
    } catch (err) {
      setStatus((err as Error).message, true);
    } finally {
      busy = false;
    }
  }

  /**
   * Opens what an action row in the results stands for, such as "Create
   * new bookmark": asks the provider for the row's actions and starts the
   * one the row names (a form, or an open, copy or run
   * action), instead of opening a page.
   */
  async function startRowAction(item: ResultItem, mode: OpenMode): Promise<void> {
    if (!host.actions || !live) return;
    savedQuery = query();
    try {
      const actions = await host.actions(item);
      const action = actions.find((a) => a.id === item.actionId);
      if (closed || !action) return;
      if (action.ask) await showActions(item, actions);
      if (action.ask) askFirst(action);
      else await chooseAction(item, action, undefined, mode);
    } catch (err) {
      setStatus((err as Error).message, true);
    }
  }

  /**
   * Runs the action in the prompt view through the provider with what was
   * typed, then goes back to the results, or shows the error and stays put.
   */
  async function submitAction(): Promise<void> {
    if (view.kind !== "prompt" || busy || !host.runAction) return;
    const { item, action } = view;
    const value = input.value;
    await runThenShowResults(() => host.runAction!(item, action.id, value), action.removesItem ? undefined : item.id, { clearPicks: !!item.bulk });
  }

  /**
   * Goes one level back: from a prompt to the actions list,
   * from the bookmark form to the actions list or results it came from,
   * from an action's question to its actions list (answering No), from
   * the actions list to the results, and from the command list to
   * the empty search. In the results it takes the next step of escStep,
   * the same in every source: clear the picked rows, go back from the
   * /keys sheet, clear what was typed after the command, leave the folders
   * for the top level, and last close the palette.
   */
  function back(): void {
    if (view.kind === "results") {
      stepOut();
      return;
    }
    if (view.kind === "prompt") {
      if (view.actions) void showActions(view.item, view.actions);
      else showResults(view.item.id);
    } else if (view.kind === "pick") {
      finishPick(null);
    } else if (view.kind === "form") {
      clearForm();
      focusInput();
      if (view.actions) void showActions(view.item, view.actions);
      else showResults(view.item.id);
    } else if (view.kind === "actions" && view.asking) {
      dropAsk();
    } else if (view.kind === "actions") {
      showResults(view.item.id);
    } else if (view.kind === "commands") {
      setInput("");
      leaveCommands();
    }
  }

  /**
   * Takes the results view's next esc step (see escStep): clears the
   * picked rows, returns from the /keys sheet to what was showing before,
   * clears what was typed (keeping the command and the folder), goes
   * straight to the top level from inside folders, with the folder you
   * were in there selected, or closes the palette.
   */
  function stepOut(): void {
    const step = escStep({
      picked: picks.size,
      sheetBack: sheet.canReturn && isKeysProvider(providerId),
      typed: !isEmptyQuery(query(), settings.commandPrefix),
      inFolder: inFolder(),
    });
    if (step === "picks") {
      clearPicks();
    } else if (step === "back") {
      setInput(sheet.leave());
      leaveCommands();
    } else if (step === "text" && inFolder()) {
      browseFolder(folder?.id);
    } else if (step === "text") {
      setInput(commandHead(query()));
      onQueryInput();
    } else if (step === "folder") {
      browseFolder(undefined, crumbs[0]?.id);
    } else if (live) {
      close();
    }
  }

  /**
   * Tells whether the results are the /keys shortcut sheet, which is read,
   * not chosen from: it has no selection and its rows cannot be opened.
   */
  function isSheet(): boolean {
    return view.kind === "results" && isKeysProvider(providerId);
  }

  /**
   * Scrolls the shortcut sheet a few rows or most of a screen.
   */
  function scrollSheet(by: "row" | "page", direction: 1 | -1): void {
    list.scrollBy({ top: direction * (by === "row" ? SHEET_STEP_PX : list.clientHeight * 0.9) });
  }

  /**
   * Acts on a row: opens a result or the form an action row stands for,
   * enters a folder or list, picks a "/" command, or chooses an action or
   * confirms. With rows picked in a source whose ↵ does something of its
   * own, such as /tabs, it shows the actions for the picked rows instead.
   */
  function activate(index: number, e: KeyboardEvent | MouseEvent): void {
    if (isSheet()) return;
    if (view.kind === "results" && picks.size > 0 && picksToActions()) void showActions(picks.bulk(currentPickNoun()));
    else if (view.kind === "results" && items[index]?.stack && !items[index].stack?.opens) toggleStack(index);
    else if (view.kind === "results" && opensFolderRow(items[index], e)) void openItem(index, modeFromEvent(e, settings.openMode));
    else if (view.kind === "results" && items[index]?.folder) enterFolder(items[index].id);
    else if (view.kind === "results" && items[index]?.actionId) void startRowAction(items[index], modeFromEvent(e, settings.openMode));
    else if (view.kind === "results") void openItem(index, modeFromEvent(e, settings.openMode));
    else if (view.kind === "commands") completeCommand(view.shown[index]);
    else if (view.kind === "actions") pickAction(view.shown[index], e);
    else if (view.kind === "pick") finishPick(view.shown[index]?.id ?? null);
  }

  /**
   * Tells whether ⌘↵ (or ⌘click) opens a folder row itself instead of
   * entering it, for folder rows that can be opened, such as a GitHub org
   * (opened on GitHub).
   */
  function opensFolderRow(item: ResultItem | undefined, e: KeyboardEvent | MouseEvent): boolean {
    return !!item?.folder && !!item.folderKeys?.openLabel && isPrimaryMod(e, false);
  }

  /**
   * Hides the palette at once, waits for the host to open the result, then
   * tears down, so the fallback window is not closed mid-request. With
   * pages picked, it sends them all, so they open together.
   */
  async function openItem(index: number, mode: OpenMode): Promise<void> {
    const item = items[index];
    if (!item || item.actionId || (item.stack && !item.stack.opens) || (item.folder && !item.folderKeys?.openLabel) || closed || !live) return;
    const target = picks.size > 0 && view.kind === "results" ? { ...item, bulk: picks.pages() } : item;
    await handOff(() => host.open(target, mode));
  }

  /**
   * Tears the palette down once and tells the host, which removes the
   * overlay or closes the fallback window.
   */
  function close(): void {
    if (closed) return;
    closed = true;
    unwatchEdges();
    outlineResizes.disconnect();
    window.removeEventListener("focus", onWindowFocus);
    window.removeEventListener("blur", syncFocusHint);
    root.remove();
    host.onClose();
  }

  input.addEventListener("input", () => {
    syncNotice();
    if (view.kind === "results") clearPicks();
    if (view.kind === "results" || view.kind === "commands") onQueryInput();
    else if (view.kind === "actions") renderActions();
    else if (view.kind === "pick") renderPick();
    else if (view.kind === "prompt") setStatus("");
  });

  input.addEventListener("keydown", (e) => {
    const intent = keyIntent(e, {
      live,
      menuOpen: menu.isOpen(),
      view: view.kind,
      paletteKeys: settings.paletteKeys,
      commands,
      sheet: isSheet(),
      multiSelect,
      item: view.kind === "results" ? items[selected] : undefined,
      hasStacks: foldedItems.some((i) => i.stack),
      caretAtEnd: caretAt(true),
      caretAtStart: caretAt(false),
      inFolder: view.kind === "results" && inFolder(),
      typed: !isEmptyQuery(query(), settings.commandPrefix),
      reorder: view.kind === "results" && reorderable,
      notice: noticeShows(),
    });
    if (intent.kind === "composing") return;
    if (intent.kind === "toggle-menu") {
      e.preventDefault();
      menu.toggle();
      return;
    }
    if (intent.kind === "menu-rows") {
      e.preventDefault();
      cycleRowLayout();
      menu.refresh();
      return;
    }
    if (menu.handleKey(e)) {
      e.preventDefault();
      return;
    }
    if (intent.kind === "none") return;
    e.preventDefault();
    if (intent.kind === "jump") e.stopPropagation();
    runIntent(intent, e);
  });

  /**
   * Does what a key press in the search field maps to (see keyIntent),
   * once the gear menu has had its turn.
   */
  function runIntent(intent: KeyIntent, e: KeyboardEvent): void {
    switch (intent.kind) {
      case "jump":
        completeCommand(intent.command);
        break;
      case "favorite":
        if (view.kind === "results" && items[selected]?.favoriteKey) void toggleFavorite(items[selected]);
        else if (view.kind === "actions" && view.item.favoriteKey) void toggleFavorite(view.item);
        break;
      case "keys":
        showKeys();
        break;
      case "sheet-scroll":
        scrollSheet(intent.by, intent.direction);
        break;
      case "rows":
        cycleRowLayout();
        break;
      case "actions":
        if (view.kind === "results" && picks.size > 0) void showActions(picks.bulk(currentPickNoun()));
        else if (view.kind === "results" && items[selected] && !onActionRow() && !items[selected].list) void showActions(items[selected]);
        else if (view.kind === "actions") showResults(view.item.id);
        break;
      case "pick-toggle":
        pick(selected);
        anchorHere();
        break;
      case "pick-move":
        if (!hasAnchor()) anchorHere();
        select(selected + intent.direction);
        pickRange(selected);
        break;
      case "move":
        if (view.kind === "actions" && view.asking) break;
        if (intent.direction > 0 && view.kind === "results" && selected >= items.length - NEAR_END_ROWS) loadMore();
        select(selected + intent.direction);
        anchorHere();
        break;
      case "page":
        if (view.kind === "actions" && view.asking) break;
        pageStep(intent.direction);
        anchorHere();
        break;
      case "reorder":
        void moveInOrder(intent.direction);
        break;
      case "all-stacks":
        setAllStacks(intent.open);
        break;
      case "stack":
        toggleStack(selected, intent.open);
        break;
      case "folder-open":
        if (items[selected]?.folder) enterFolder(items[selected].id);
        break;
      case "folder-of":
        if (items[selected]?.folderId) enterFolder(items[selected].folderId ?? "", items[selected].id);
        break;
      case "folder-up":
        goUp();
        break;
      case "complete":
        if (view.kind === "commands") completeCommand(view.shown[selected]);
        break;
      case "notice-run":
        if (notice?.content.buttons[0]) runNotice(notice.content.buttons[0].target);
        break;
      case "notice-dismiss":
        dismissNotice();
        break;
      case "enter":
        if (view.kind === "prompt") void submitAction();
        else activate(selected, e);
        break;
      case "back":
        back();
        break;
    }
  }

  list.addEventListener("mousemove", (e) => {
    if (view.kind === "actions" && view.asking) return;
    const row = (e.target as HTMLElement).closest<HTMLElement>(".bp-row");
    if (row && Number(row.dataset.index) !== selected) select(Number(row.dataset.index), false);
  });

  list.addEventListener("mousedown", (e) => e.preventDefault());

  list.addEventListener("scroll", () => {
    if (nearEnd()) loadMore();
  });

  list.addEventListener("wheel", (e) => {
    if (e.deltaY > 0 && nearEnd()) loadMore();
  });

  list.addEventListener("click", (e) => {
    if (view.kind === "actions" && view.asking && (e.target as HTMLElement).closest(".bp-ask")) {
      pickAction(view.asking, e);
      return;
    }
    const row = (e.target as HTMLElement).closest<HTMLElement>(".bp-row");
    if (!row) return;
    const index = Number(row.dataset.index);
    if (multiSelect && view.kind === "results" && isPrimaryMod(e, false) && !e.shiftKey) {
      pick(index);
      select(index);
      anchorHere();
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
  if (takesFocus) {
    bar.addEventListener("click", () => focusInput());
    window.addEventListener("focus", onWindowFocus);
    window.addEventListener("blur", syncFocusHint);
    input.focus();
  }
  syncFocusHint();
  if (host.initialQuery) setInput(host.initialQuery);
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
    const rows = view.kind === "results" ? items : [];
    const shown = rows.length ? { details: rows.some((i) => !!i.subtitle), info: rows.some((i) => !!i.detail) } : undefined;
    const { change, label } = nextRowLayout(settings, shown);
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
    menu.syncLabels();
    if (view.kind === "results") setHints("results");
  }

  /**
   * Switches the open palette to another query, such as "/tabs " from a
   * shortcut. Leaves any actions, prompt or form view first, restoring
   * the editable input and the results placeholder just like showResults
   * does, then searches. Returns false when that query is already showing.
   */
  function setQuery(next: string): boolean {
    if (closed || (view.kind === "results" && query() === next)) return false;
    folder = undefined;
    input.readOnly = false;
    setInput(next);
    leaveCommands();
    syncFocusHint();
    if (takesFocus) input.focus();
    return true;
  }

  return { destroy: close, applySettings, setQuery };
}
