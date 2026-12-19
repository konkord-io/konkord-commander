import { quantity } from "../shared/text";
import { isSaveChord } from "../shared/platform";
import { DEFAULT_PALETTE_KEYS, type PaletteKeys } from "../shared/palette-keys";
import {
  BUILTIN_LABELS,
  BUILTIN_PREFIXES,
  DEFAULT_REFRESH,
  loadCommands,
  newCommandId,
  saveCommands,
  shortcutProblem,
  sourceHostPattern,
  sourceUrlProblem,
  validateCommand,
  watchCommands,
  type BuiltinType,
  type CommandConfig,
  type CommandType,
  type RefreshInterval,
} from "../shared/commands";
import {
  loadCommandTokens,
  loadTokenOwners,
  removeCommandTokens,
  saveCommandTokens,
  type OwnerTokens,
} from "../shared/tokens";
import { request } from "../shared/messaging";
import { commandText, DEFAULT_COMMAND_PREFIX } from "../shared/query";
import type { Settings } from "../shared/settings";
import { IS_MAC } from "../shared/platform";
import { formatShortcut, shortcutFromEvent } from "../shared/shortcut";
import { el } from "../shared/dom";
import { button, byId } from "./dom";
import { createAccountRows } from "./github-accounts";
import { iconTile, type OptionIcon } from "./icons";
import { CHROME_COMMANDS, chromeShortcuts, SHORTCUTS_PAGE } from "../shared/chrome-commands";
import { SOURCE_TOKEN_OWNER, sourceFetch } from "../background/custom/provider";
import { parseDiscovery, parseSearch } from "../background/custom/protocol";

type View = "home" | "choose" | "form";

const TYPE_ICONS: Record<CommandType, OptionIcon> = { github: "github", bookmarks: "folder", custom: "plug" };
const TYPE_NAMES: Record<CommandType, string> = { github: "GitHub repos", bookmarks: "Bookmark folders", custom: "Your own service" };
const TRY_WORDS: Record<CommandType, string> = { github: "porter", bookmarks: "invoice", custom: "status" };
const MORE_LABELS: Record<CommandType, string> = {
  github: "More options: shortcut, repo list refresh, archived repos",
  bookmarks: "More options: shortcut, one list or by folder",
  custom: "More options: shortcut",
};
const BUILTIN_SHORTCUTS: Partial<Record<BuiltinType, string>> = { tabs: CHROME_COMMANDS.tabs, history: CHROME_COMMANDS.history };
const KEYWORD_MAX = 16;

let commands: CommandConfig[] = [];
let tokenOwners: Record<string, string[]> = {};
let editing: CommandConfig | null = null;
let draftType: CommandType = "github";
let view: View = "home";
let shortcut: string | undefined;
let recording = false;
let keywordTouched = false;
let nameTouched = false;
let folderNames = new Map<string, string>();
let symbol: string = DEFAULT_COMMAND_PREFIX;
let paletteKeys: PaletteKeys = DEFAULT_PALETTE_KEYS;
const accounts = createAccountRows({ onFirstAdded: (owner) => suggest(owner, `${owner} repos`) });

/**
 * Lists the owners of a GitHub command that have no token on this
 * computer, such as after the command synced from another computer.
 */
function missingTokens(cmd: CommandConfig): string[] {
  const have = tokenOwners[cmd.id] ?? [];
  return (cmd.github?.owners ?? []).filter((o) => !have.includes(o.toLowerCase()));
}

/**
 * Summarises what a command searches, for the line under its name in the
 * list.
 */
function describe(cmd: CommandConfig): string {
  if (cmd.type === "github") return `GitHub · ${cmd.github?.owners.join(", ") ?? ""}`;
  if (cmd.type === "custom") return `Your own service · ${cmd.custom?.url ?? ""}`;
  const names = (cmd.bookmarks?.folderIds ?? []).map((id) => folderNames.get(id) ?? "Missing folder");
  return `Bookmarks · ${names.join(", ")}`;
}

/**
 * Builds the right side of a command's row: what still needs doing, in
 * red, or else its shortcut.
 */
function rowState(cmd: CommandConfig): HTMLElement | null {
  const missing = cmd.type === "github" ? missingTokens(cmd) : [];
  const lost = cmd.type === "bookmarks" && (cmd.bookmarks?.folderIds ?? []).some((id) => !folderNames.has(id));
  if (missing.length || lost) {
    const state = el("span", "opt-state");
    state.append(el("i", "opt-dot is-bad"), missing.length ? `${missing.join(", ")} ${missing.length === 1 ? "needs" : "need"} a token` : "A folder is missing");
    return state;
  }
  return cmd.shortcut ? el("kbd", "opt-kbd", formatShortcut(cmd.shortcut, IS_MAC)) : null;
}

/**
 * Builds the fixed-width column holding a command's keyword chip, so the
 * names after it line up from row to row.
 */
function keywordCell(text: string): HTMLElement {
  const cell = el("span", "opt-kw-cell");
  cell.append(el("span", "opt-kw", text));
  return cell;
}

/**
 * Draws your commands as rows that open the editor, or an invitation to
 * add the first one.
 */
async function renderList(): Promise<void> {
  tokenOwners = await loadTokenOwners();
  const list = byId("commands-list");
  if (!commands.length) {
    const empty = el("div", "opt-row");
    empty.append(el("span", "opt-note", "No commands yet. A command searches one source, such as your GitHub repos, a bookmark folder or your own service."));
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(
    ...commands.map((cmd) => {
      const row = el("button", "opt-row opt-list-row");
      row.type = "button";
      const text = el("span", "opt-text");
      text.append(el("span", "opt-label", cmd.label), el("span", "opt-note", describe(cmd)));
      row.append(iconTile(TYPE_ICONS[cmd.type]), keywordCell(commandText(symbol, cmd.prefix)), text);
      const state = rowState(cmd);
      if (state) row.append(state);
      row.append(el("span", "opt-chev", "›"));
      row.addEventListener("click", () => void openEditor(cmd, cmd.type));
      return row;
    }),
  );
}

/**
 * Draws the built-in commands with the Chrome shortcut that opens each
 * directly, as Chrome shows it (the person may have changed or removed it).
 */
async function renderBuiltins(): Promise<void> {
  const keys = await chromeShortcuts();
  byId("commands-builtin").replaceChildren(
    ...BUILTIN_PREFIXES.map((prefix) => {
      const row = el("div", "opt-row opt-list-row");
      const text = el("span", "opt-text");
      text.append(el("span", "opt-label", BUILTIN_LABELS[prefix]));
      row.append(keywordCell(commandText(symbol, prefix)), text);
      const command = BUILTIN_SHORTCUTS[prefix];
      const key = command ? keys.get(command) : "";
      if (key) row.append(el("kbd", "opt-kbd", key));
      return row;
    }),
  );
}

/**
 * Switches the Commands tab between the list, the source cards and the
 * editor. The settings tabs hide while a form is open, and the page
 * scrolls back to the top.
 */
function showView(next: View): void {
  view = next;
  byId("cmd-home").hidden = next !== "home";
  byId("cmd-choose").hidden = next !== "choose";
  byId("command-editor").hidden = next !== "form";
  document.body.classList.toggle("opt-in-form", next !== "home");
  window.scrollTo({ top: 0 });
}

/**
 * Opens the first step of adding a command: what it should search.
 */
function openChooser(): void {
  closeEditor();
  showView("choose");
  byId("cmd-choose").querySelector<HTMLButtonElement>(".opt-source")?.focus();
}

/**
 * Draws the editor's breadcrumb: Commands, then the command's name, or for
 * a new command "New command" (back to the source cards) and its source.
 */
function renderCrumb(): void {
  const crumb = byId("cmd-crumb");
  const sep = (): HTMLElement => el("span", "opt-crumb-sep", "›");
  const home = button("Commands", () => showHome(), "opt-link");
  if (editing) {
    crumb.replaceChildren(home, sep(), el("span", undefined, editing.label));
    return;
  }
  crumb.replaceChildren(home, sep(), button("New command", openChooser, "opt-link"), sep(), el("span", undefined, TYPE_NAMES[draftType]));
}

/**
 * Shows the example under the keyword and name: what to type in the
 * palette and what it searches.
 */
function renderTry(): void {
  const keyword = byId<HTMLInputElement>("cmd-prefix").value.trim() || byId<HTMLInputElement>("cmd-prefix").placeholder;
  const name = byId<HTMLInputElement>("cmd-label").value.trim() || "this command";
  const word = TRY_WORDS[draftType];
  byId("cmd-try").replaceChildren("In the palette:", el("kbd", "opt-kbd", `${commandText(symbol, keyword)} ${word}`), `→ searches ${name} for “${word}”`);
}

/**
 * Turns a name into a keyword the palette accepts: lower case letters,
 * digits and dashes, at most 16 long.
 */
function keywordFrom(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "")
    .replace(/^-+/, "")
    .slice(0, KEYWORD_MAX);
}

/**
 * Fills in the keyword and name from what the command searches, as long as
 * you have not typed your own.
 */
function suggest(keyword: string, name: string): void {
  if (!keywordTouched) byId<HTMLInputElement>("cmd-prefix").value = keywordFrom(keyword);
  if (!nameTouched) byId<HTMLInputElement>("cmd-label").value = name;
  renderTry();
}

/**
 * Counts the bookmarks in a folder and all its subfolders.
 */
function countBookmarks(node: chrome.bookmarks.BookmarkTreeNode): number {
  return (node.children ?? []).reduce((sum, child) => sum + (child.url ? 1 : countBookmarks(child)), 0);
}

/**
 * Reads the bookmark tree and remembers every folder's name, for the list
 * summaries and the folder picker.
 */
async function loadFolders(): Promise<chrome.bookmarks.BookmarkTreeNode[]> {
  const tree = await chrome.bookmarks.getTree();
  folderNames = new Map();
  /**
   * Records the name of every folder under the given nodes, at any depth.
   */
  const walk = (nodes: chrome.bookmarks.BookmarkTreeNode[]): void => {
    for (const n of nodes) {
      if (n.url) continue;
      if (n.title) folderNames.set(n.id, n.title);
      if (n.children) walk(n.children);
    }
  };
  walk(tree);
  return tree;
}

/**
 * Draws the folder picker as an indented tree of checkboxes, each with how
 * many bookmarks it holds, and the command's folders ticked.
 */
async function renderFolders(selected: string[]): Promise<void> {
  const tree = await loadFolders();
  const box = byId("cmd-folders");
  box.textContent = "";
  /**
   * Adds a checkbox row for each titled folder, indented by its depth and
   * remembering the folders above it.
   */
  const walk = (nodes: chrome.bookmarks.BookmarkTreeNode[], depth: number, ancestors: string[]): void => {
    for (const n of nodes) {
      if (n.url) continue;
      if (n.title) {
        const label = el("label", "opt-tree-row");
        label.style.paddingLeft = `${depth * 18}px`;
        const check = el("input");
        check.type = "checkbox";
        check.value = n.id;
        check.checked = selected.includes(n.id);
        check.dataset.ancestors = ancestors.join(",");
        check.dataset.name = n.title;
        const total = countBookmarks(n);
        label.append(check, document.createTextNode(n.title), el("span", "opt-tree-count", `· ${quantity(total, "bookmark")}`));
        box.append(label);
      }
      if (n.children) walk(n.children, n.title ? depth + 1 : depth, [...ancestors, n.id]);
    }
  };
  walk(tree, 0, []);
  syncFolderTree();
}

/**
 * Shows the folders inside a checked folder as checked, dimmed and locked,
 * since a chosen folder always includes its subfolders. Unlocking a folder
 * when its parent is unchecked leaves it unchecked.
 */
function syncFolderTree(): void {
  const chosen = new Set<string>();
  for (const check of byId("cmd-folders").querySelectorAll<HTMLInputElement>("input[type=checkbox]")) {
    const inherited = (check.dataset.ancestors ?? "").split(",").some((id) => chosen.has(id));
    if (inherited) {
      check.checked = true;
    } else if (check.disabled) {
      check.checked = false;
    }
    check.disabled = inherited;
    check.closest(".opt-tree-row")?.classList.toggle("is-inherited", inherited);
    if (check.checked && !inherited) chosen.add(check.value);
  }
}

/**
 * Suggests a keyword and name from the first folder ticked in the picker.
 */
function suggestFromFolders(): void {
  const first = byId("cmd-folders").querySelector<HTMLInputElement>("input:checked:not(:disabled)");
  if (first?.dataset.name) suggest(first.dataset.name, first.dataset.name);
}


/**
 * Shows the parts of the editor that belong to the command's source and
 * hides the others.
 */
function showTypeFields(type: CommandType): void {
  for (const section of byId("command-editor").querySelectorAll<HTMLElement>("[data-type]")) {
    section.hidden = section.dataset.type !== type;
  }
}

/**
 * Tells whether a command has a choice under More options other than the
 * default, so the editor opens with them shown instead of hidden.
 */
function hasExtras(cmd: CommandConfig): boolean {
  return !!cmd.shortcut || (cmd.github?.refresh ?? DEFAULT_REFRESH) !== DEFAULT_REFRESH || !!cmd.github?.includeArchived || !!cmd.bookmarks?.grouped;
}

/**
 * Opens the editor for an existing command, or for a new one of the given
 * source when given null, with one row per account holding the token saved
 * for it.
 */
async function openEditor(cmd: CommandConfig | null, type: CommandType): Promise<void> {
  editing = cmd;
  draftType = type;
  keywordTouched = !!cmd;
  nameTouched = !!cmd;
  accounts.cancel();
  const saved: OwnerTokens = cmd ? await loadCommandTokens(cmd.id) : {};
  accounts.load(cmd?.github?.owners ?? [], saved);
  const form = byId<HTMLFormElement>("command-editor");
  const draft: CommandConfig = cmd ?? { id: "", prefix: "", label: "", type };
  const refresh = draft.github?.refresh ?? DEFAULT_REFRESH;
  for (const radio of form.querySelectorAll<HTMLInputElement>("input[name=refresh]")) radio.checked = radio.value === refresh;
  byId<HTMLInputElement>("cmd-archived").checked = draft.github?.includeArchived === true;
  const layout = draft.bookmarks?.grouped ? "grouped" : "flat";
  for (const radio of form.querySelectorAll<HTMLInputElement>("input[name=bmLayout]")) radio.checked = radio.value === layout;
  byId<HTMLInputElement>("cmd-prefix").value = draft.prefix;
  byId<HTMLInputElement>("cmd-label").value = draft.label;
  byId<HTMLInputElement>("cmd-prefix").placeholder = { github: "acme", bookmarks: "work", custom: "ops" }[type];
  byId<HTMLInputElement>("cmd-label").placeholder = { github: "Acme repos", bookmarks: "Work bookmarks", custom: "Named by the service" }[type];
  byId<HTMLInputElement>("cmd-source-url").value = draft.custom?.url ?? "";
  byId<HTMLInputElement>("cmd-source-token").value = saved[SOURCE_TOKEN_OWNER]?.token ?? "";
  const result = byId("cmd-source-result");
  result.textContent = "Check asks the service what it offers. Saving asks Chrome for access to its site.";
  result.classList.remove("opt-good", "opt-bad");
  const more = byId<HTMLDetailsElement>("cmd-more");
  more.open = hasExtras(draft);
  byId("cmd-more-summary").textContent = MORE_LABELS[type];
  shortcut = draft.shortcut;
  stopRecording();
  accounts.render();
  void renderFolders(draft.bookmarks?.folderIds ?? []);
  showTypeFields(type);
  renderCrumb();
  renderTry();
  byId("cmd-delete").hidden = !cmd;
  byId("cmd-error").textContent = "";
  showView("form");
  if (cmd) {
    byId<HTMLInputElement>("cmd-prefix").focus();
  } else if (type === "github") {
    byId("cmd-orgs").querySelector<HTMLInputElement>(".opt-account-add input")?.focus();
  } else if (type === "custom") {
    byId<HTMLInputElement>("cmd-source-url").focus();
  }
}

/**
 * Shows the command's shortcut on the record button, or what to do while
 * recording, and shows Clear only when there is a shortcut.
 */
function renderShortcut(): void {
  const record = byId<HTMLButtonElement>("cmd-shortcut");
  record.classList.toggle("is-recording", recording);
  record.setAttribute("aria-pressed", String(recording));
  record.textContent = recording ? "Press keys… (esc to cancel)" : shortcut ? formatShortcut(shortcut, IS_MAC) : "Record shortcut";
  byId("cmd-shortcut-clear").hidden = recording || !shortcut;
}

/**
 * Starts listening for the next key combination to use as the command's
 * shortcut.
 */
function startRecording(): void {
  recording = true;
  byId("cmd-error").textContent = "";
  renderShortcut();
}

/**
 * Stops listening for a shortcut and shows the current one again.
 */
function stopRecording(): void {
  recording = false;
  renderShortcut();
}

/**
 * Takes a key press while recording: Escape cancels, modifier keys alone
 * are waited past, and a full combination is kept unless the palette or
 * Chrome needs it or another command already has it.
 */
function onShortcutKey(e: KeyboardEvent): void {
  if (!recording) return;
  if (e.key === "Tab") return;
  e.preventDefault();
  e.stopPropagation();
  if (e.key === "Escape") return stopRecording();
  if (["Meta", "Control", "Alt", "Shift"].includes(e.key)) return;
  const pressed = shortcutFromEvent(e);
  const error = byId("cmd-error");
  const problem = shortcutProblem(pressed, editing?.id ?? "", commands, symbol, paletteKeys);
  if (problem || !pressed) {
    error.textContent = pressed && problem ? problem.replace(/^That shortcut/, formatShortcut(pressed, IS_MAC)) : (problem ?? "");
    return;
  }
  error.textContent = "";
  shortcut = pressed;
  stopRecording();
}

/**
 * Forgets the command being edited and stops any sign-in.
 */
function closeEditor(): void {
  editing = null;
  accounts.clear();
}

/**
 * Leaves the editor or the source cards without saving and shows the list.
 */
function showHome(): void {
  closeEditor();
  showView("home");
}

/**
 * Reads the editor's fields into a command.
 */
function readDraft(): CommandConfig {
  const form = byId<HTMLFormElement>("command-editor");
  const type = draftType;
  const cmd: CommandConfig = {
    id: editing?.id ?? newCommandId(),
    prefix: byId<HTMLInputElement>("cmd-prefix").value.trim().replace(/^[/>:;!]/, "").toLowerCase(),
    label: byId<HTMLInputElement>("cmd-label").value.trim(),
    type,
  };
  if (shortcut) cmd.shortcut = shortcut;
  if (type === "github") {
    const refresh = (form.querySelector<HTMLInputElement>("input[name=refresh]:checked")?.value ?? DEFAULT_REFRESH) as RefreshInterval;
    cmd.github = {
      owners: accounts.owners(),
      refresh,
      includeArchived: byId<HTMLInputElement>("cmd-archived").checked,
    };
  } else if (type === "custom") {
    cmd.custom = { url: byId<HTMLInputElement>("cmd-source-url").value.trim() };
  } else {
    const checked = byId("cmd-folders").querySelectorAll<HTMLInputElement>("input:checked:not(:disabled)");
    cmd.bookmarks = {
      folderIds: [...checked].map((c) => c.value),
      grouped: form.querySelector<HTMLInputElement>("input[name=bmLayout]:checked")?.value === "grouped",
    };
  }
  return cmd;
}

/**
 * Checks a custom source before saving: asks Chrome for access to its site
 * (first, while the click still counts as the user's), then fetches its
 * discovery response with the token. Names the command after the source
 * when no name was given. Returns a problem to show, or null.
 */
async function checkSource(cmd: CommandConfig): Promise<string | null> {
  const url = cmd.custom?.url ?? "";
  const granted = await chrome.permissions.request({ origins: [sourceHostPattern(url)] }).catch(() => false);
  if (!granted) return `Konkord Commander needs access to ${new URL(url).host} to reach the source.`;
  const token = byId<HTMLInputElement>("cmd-source-token").value.trim();
  try {
    const discovery = parseDiscovery(await sourceFetch(url, token, "The source"), url);
    if (!byId<HTMLInputElement>("cmd-label").value.trim() && discovery.name) cmd.label = discovery.name;
    return null;
  } catch (err) {
    return (err as Error).message;
  }
}

/**
 * Checks the service in the editor without saving: asks Chrome for access
 * to its site (first, while the click still counts as the user's), fetches
 * its discovery response with the token, runs one empty search, says what
 * came back, or what went wrong, in red, and suggests a keyword and name
 * from the service's own name.
 */
async function testSource(): Promise<void> {
  const result = byId("cmd-source-result");
  /**
   * Shows the check's outcome under the address.
   */
  const show = (text: string, ok: boolean): void => {
    result.textContent = text;
    result.classList.toggle("opt-good", ok);
    result.classList.toggle("opt-bad", !ok);
  };
  const url = byId<HTMLInputElement>("cmd-source-url").value.trim();
  const problem = sourceUrlProblem(url);
  if (problem) return show(problem, false);
  const granted = await chrome.permissions.request({ origins: [sourceHostPattern(url)] }).catch(() => false);
  if (!granted) return show(`Konkord Commander needs access to ${new URL(url).host} to reach the source.`, false);
  const token = byId<HTMLInputElement>("cmd-source-token").value.trim();
  show("Checking…", true);
  try {
    const discovery = parseDiscovery(await sourceFetch(url, token, "The source"), url);
    const search = new URL(discovery.searchUrl);
    search.searchParams.set("q", "");
    search.searchParams.set("limit", "50");
    const found = parseSearch(await sourceFetch(search.href, token, "The search"), url, 50);
    const name = discovery.name ? `“${discovery.name}”` : "The source";
    show(`Works: ${name} · ${quantity(discovery.actions.length, "general action")} · an empty search returned ${quantity(found.items.length, "result")}.`, true);
    if (discovery.name) suggest(discovery.name, discovery.name);
  } catch (err) {
    show((err as Error).message, false);
  }
}

/**
 * Validates and saves the command in the editor, together with the token
 * of each of its accounts, and drops its cached repo lists so they are
 * fetched again with those tokens.
 */
async function submit(e: SubmitEvent): Promise<void> {
  e.preventDefault();
  const error = byId("cmd-error");
  const cmd = readDraft();
  if (!cmd.label) cmd.label = cmd.prefix;
  const problem = validateCommand(cmd, commands, symbol, paletteKeys) ?? (cmd.type === "github" ? await accounts.check() : cmd.type === "custom" ? await checkSource(cmd) : null);
  if (problem) {
    error.textContent = problem;
    return;
  }
  error.textContent = "";
  const tokens: OwnerTokens = cmd.type === "github" ? accounts.tokens() : {};
  const sourceToken = byId<HTMLInputElement>("cmd-source-token").value.trim();
  if (cmd.type === "custom" && sourceToken) tokens[SOURCE_TOKEN_OWNER] = { token: sourceToken, login: "", method: "token" };
  const next = editing ? commands.map((c) => (c.id === cmd.id ? cmd : c)) : [...commands, cmd];
  await saveCommands(next);
  if (Object.keys(tokens).length) {
    await saveCommandTokens(cmd.id, tokens);
  } else {
    await removeCommandTokens(cmd.id);
  }
  await request({ type: "clearRepoCache", commandId: cmd.id });
  commands = next;
  showHome();
  await renderList();
}

/**
 * Deletes the command being edited after asking, together with its tokens
 * and cached repo lists.
 */
async function remove(): Promise<void> {
  const cmd = editing;
  if (!cmd || !confirm(`Delete ${commandText(symbol, cmd.prefix)}?`)) return;
  await saveCommands(commands.filter((c) => c.id !== cmd.id));
  await removeCommandTokens(cmd.id);
  await request({ type: "clearRepoCache", commandId: cmd.id });
  showHome();
}

/**
 * Follows changed settings: the palette shortcuts the editor checks
 * against, and the command symbol shown in the list, the built-in commands
 * and the example in the editor.
 */
function applySettings(next: Settings): void {
  paletteKeys = next.paletteKeys;
  if (next.commandPrefix === symbol) return;
  symbol = next.commandPrefix;
  void renderList();
  void renderBuiltins();
  if (view === "form") renderTry();
}

/**
 * Sets up the Commands tab from the loaded settings and keeps it in step
 * with stored commands. Returns what the page calls when settings change.
 */
export async function initCommands(settings: Settings): Promise<{ applySettings(next: Settings): void }> {
  symbol = settings.commandPrefix;
  paletteKeys = settings.paletteKeys;
  commands = await loadCommands();
  await loadFolders();
  await renderList();
  await renderBuiltins();
  watchCommands((next) => {
    commands = next;
    void renderList();
  });
  const form = byId<HTMLFormElement>("command-editor");
  form.addEventListener("submit", (e) => void submit(e));
  form.addEventListener("keydown", (e) => {
    if (isSaveChord(e)) {
      e.preventDefault();
      form.requestSubmit();
    }
  });
  byId("cmd-add").addEventListener("click", openChooser);
  for (const card of document.querySelectorAll<HTMLButtonElement>("[data-source]")) {
    card.addEventListener("click", () => void openEditor(null, card.dataset.source as CommandType));
  }
  for (const back of document.querySelectorAll<HTMLElement>("#panel-commands [data-crumb=home]")) back.addEventListener("click", showHome);
  byId("cmd-chrome-shortcuts").addEventListener("click", () => void chrome.tabs.create({ url: SHORTCUTS_PAGE }));
  byId("cmd-folders").addEventListener("change", () => {
    syncFolderTree();
    suggestFromFolders();
  });
  byId("cmd-prefix").addEventListener("input", () => {
    keywordTouched = true;
    renderTry();
  });
  byId("cmd-label").addEventListener("input", () => {
    nameTouched = true;
    renderTry();
  });
  byId("cmd-device-cancel").addEventListener("click", accounts.cancel);
  byId("cmd-source-test").addEventListener("click", () => void testSource());
  byId("cmd-delete").addEventListener("click", () => void remove());
  const record = byId<HTMLButtonElement>("cmd-shortcut");
  record.addEventListener("click", () => (recording ? stopRecording() : startRecording()));
  record.addEventListener("keydown", onShortcutKey);
  record.addEventListener("blur", () => recording && stopRecording());
  byId("cmd-shortcut-clear").addEventListener("click", () => {
    shortcut = undefined;
    renderShortcut();
  });
  window.addEventListener("hashchange", () => {
    if (view !== "home") showHome();
  });
  return { applySettings };
}
