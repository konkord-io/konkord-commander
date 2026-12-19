import { isSaveChord } from "../shared/platform";
import { DEFAULT_PALETTE_KEYS, type PaletteKeys } from "../shared/palette-keys";
import {
  BUILTIN_LABELS,
  BUILTIN_PREFIXES,
  cleanOwner,
  DEFAULT_REFRESH,
  loadCommands,
  newCommandId,
  parseOwners,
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
  DEVICE_FLOW_PERMISSIONS,
  GITHUB_CLIENT_ID,
  SIGN_IN_EXPIRED,
  getViewer,
  listViewerOrgs,
  pollDeviceToken,
  requestDeviceCode,
  tokenCreationUrl,
  type DeviceCode,
} from "../shared/github-api";
import {
  loadCommandTokens,
  loadTokenOwners,
  removeCommandTokens,
  saveCommandTokens,
  type GithubToken,
  type OwnerTokens,
} from "../shared/tokens";
import { request } from "../shared/messaging";
import { commandText, DEFAULT_COMMAND_PREFIX } from "../shared/query";
import { loadSettings, watchSettings } from "../shared/settings";
import { IS_MAC } from "../shared/platform";
import { formatShortcut, shortcutFromEvent } from "../shared/shortcut";
import { el } from "../shared/dom";
import { button, byId } from "./dom";
import { iconTile, type OptionIcon } from "./icons";
import { CHROME_COMMANDS } from "../background/chrome-commands";
import { SOURCE_TOKEN_OWNER, sourceFetch } from "../background/custom/provider";
import { parseDiscovery, parseSearch } from "../background/custom/protocol";

interface OrgRow {
  owner: string;
  token: GithubToken | null;
  editing: boolean;
  draft: string;
  message: string;
  bad: boolean;
}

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
let rows: OrgRow[] = [];
let addMessage = "";
let deviceRun = 0;
let shortcut: string | undefined;
let recording = false;
let keywordTouched = false;
let nameTouched = false;
let folderNames = new Map<string, string>();
let symbol: string = DEFAULT_COMMAND_PREFIX;
let paletteKeys: PaletteKeys = DEFAULT_PALETTE_KEYS;
const suggestionCache = new Map<string, Promise<string[]>>();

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
  const keys = new Map((await chrome.commands.getAll()).map((c) => [c.name, c.shortcut]));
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
 * Suggests a keyword and name from the first account of a GitHub command.
 */
function suggestFromAccounts(): void {
  const first = rows[0]?.owner;
  if (first) suggest(first, `${first} repos`);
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
        label.append(check, document.createTextNode(n.title), el("span", "opt-tree-count", `· ${total === 1 ? "1 bookmark" : `${total} bookmarks`}`));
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
 * Creates an account row, starting with the given token or, when there is
 * none, with the steps for getting one open.
 */
function newRow(owner: string, token: GithubToken | null): OrgRow {
  return { owner, token, editing: !token, draft: "", message: "", bad: false };
}

/**
 * Checks the token pasted into a row against GitHub. A working token
 * becomes the row's token and is also given to every other row that has
 * none yet, since one token often covers several orgs.
 */
async function checkRow(row: OrgRow): Promise<boolean> {
  const value = row.draft.trim();
  if (!value) return true;
  row.message = "Checking…";
  row.bad = false;
  renderRows();
  try {
    const viewer = await getViewer(value);
    applyToken(row, { token: value, login: viewer.login, method: "token" });
    return true;
  } catch (err) {
    row.message = (err as Error).message;
    row.bad = true;
    renderRows();
    return false;
  }
}

/**
 * Gives a row a new token, shares it with rows that have none, and
 * refreshes the rows.
 */
function applyToken(row: OrgRow, token: GithubToken): void {
  row.token = token;
  row.editing = false;
  row.draft = "";
  row.message = "";
  for (const other of rows) {
    if (!other.token) {
      other.token = token;
      other.editing = false;
    }
  }
  renderRows();
}

/**
 * Builds the steps for connecting an account: create a token on GitHub
 * with the form filled in, then paste it here. Signing in with GitHub is
 * offered too when the extension has an app for it.
 */
function renderSteps(row: OrgRow): HTMLElement {
  const steps = el("div", "opt-account-steps");
  const first = el("div");
  const link = el("a", "opt-link", "Create a token on GitHub ↗");
  link.href = tokenCreationUrl(row.owner);
  link.target = "_blank";
  link.rel = "noopener";
  first.append(el("b", undefined, "1. "), link, ` It opens with read access for ${row.owner} filled in: choose “All repositories”, then Generate token.`);
  const second = el("div");
  second.append(el("b", undefined, "2. "), "Paste it here:");
  const paste = el("div", "opt-account-paste");
  const box = el("label", "opt-box");
  const input = el("input", "opt-mono");
  input.type = "password";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.placeholder = "github_pat_…";
  input.value = row.draft;
  input.setAttribute("aria-label", `GitHub token for ${row.owner}`);
  input.addEventListener("input", () => {
    row.draft = input.value;
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void checkRow(row);
    }
  });
  box.append(el("small", undefined, "Token"), input);
  paste.append(box, button("Check", () => void checkRow(row)));
  if (row.token) {
    paste.append(button("Cancel", () => {
      row.editing = false;
      row.draft = "";
      row.message = "";
      renderRows();
    }));
  }
  steps.append(first, second, paste);
  if (row.message) {
    const msg = el("span", "opt-note", row.message);
    if (row.bad) msg.classList.add("opt-bad");
    steps.append(msg);
  }
  const help = el("span", "opt-note", "A classic token with the repo and read:org scopes works too. For orgs with single sign-on, authorize the token for them on GitHub.");
  if (GITHUB_CLIENT_ID) help.append(" ", button("Or sign in with GitHub", () => void startDeviceFlow(row), "opt-link"));
  steps.append(help);
  return steps;
}

/**
 * Draws one account: its name, whether it has a token, Connect or Change
 * token, Remove, and the steps for getting a token while they are open.
 */
function renderRow(row: OrgRow): HTMLElement {
  const box = el("div", "opt-account");
  const line = el("div", "opt-row");
  const text = el("span", "opt-text");
  text.append(el("span", "opt-label", row.owner), el("span", "opt-note", row.token ? `Token for @${row.token.login}` : "Needs a token on this computer"));
  const state = el("span", "opt-state");
  state.append(el("i", row.token ? "opt-dot" : "opt-dot is-bad"), row.token ? "Connected" : "No token");
  const actions = el("span", "opt-buttons");
  if (!row.editing) {
    actions.append(
      row.token
        ? button("Change token", () => openSteps(row), "opt-button opt-ghost")
        : button("Connect", () => openSteps(row), "opt-button opt-primary"),
    );
  }
  actions.append(button("Remove", () => {
    rows = rows.filter((r) => r !== row);
    renderRows();
  }, "opt-button opt-ghost"));
  line.append(text, state, actions);
  box.append(line);
  if (row.editing) box.append(renderSteps(row));
  return box;
}

/**
 * Opens a row's steps for getting a token and focuses its token field.
 */
function openSteps(row: OrgRow): void {
  row.editing = true;
  renderRows();
  byId("cmd-orgs").querySelector<HTMLInputElement>(".opt-account-steps input")?.focus();
}

/**
 * Builds the row for adding an account: a name field with Add, any
 * problem with the name, and the accounts a known token can reach.
 */
function renderAddRow(): HTMLElement {
  const box = el("div", "opt-account opt-account-add");
  const line = el("div", "opt-row");
  const field = el("label", "opt-box");
  const input = el("input");
  input.autocomplete = "off";
  input.spellcheck = false;
  input.placeholder = "octocat";
  input.setAttribute("aria-label", "GitHub org or user");
  field.append(el("small", undefined, rows.length ? "Add another org or user" : "Add an org or user"), input);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addAccount(input.value);
    }
  });
  line.append(field, button("Add", () => addAccount(input.value)));
  box.append(line);
  if (addMessage) box.append(el("p", "opt-step-note opt-bad", addMessage));
  const token = rows.find((r) => r.token)?.token;
  if (token) box.append(renderReachable(token));
  return box;
}

/**
 * Adds an account by name, reusing the token of the last account that has
 * one. Names that are not valid or already listed are refused with a
 * message.
 */
function addAccount(text: string): void {
  const owner = cleanOwner(text);
  if (!owner) return;
  if (parseOwners(owner).length !== 1) {
    addMessage = `“${owner}” is not a valid GitHub org or user name.`;
  } else if (rows.some((r) => r.owner.toLowerCase() === owner.toLowerCase())) {
    addMessage = `“${owner}” is already listed.`;
  } else {
    addMessage = "";
    const reuse = [...rows].reverse().find((r) => r.token)?.token ?? null;
    rows.push(newRow(owner, reuse));
    if (rows.length === 1) suggestFromAccounts();
  }
  renderRows();
  byId("cmd-orgs").querySelector<HTMLInputElement>(rows.at(-1)?.editing ? ".opt-account-steps input" : ".opt-account-add input")?.focus();
}

/**
 * Redraws all accounts and the row for adding one.
 */
function renderRows(): void {
  byId("cmd-orgs").replaceChildren(...rows.map(renderRow), renderAddRow());
}

/**
 * Asks GitHub once per token which accounts it can reach: the token's own
 * user and the orgs that user belongs to. A failed answer is forgotten so
 * the next try asks again.
 */
function reachableAccounts(token: GithubToken): Promise<string[]> {
  let pending = suggestionCache.get(token.token);
  if (!pending) {
    pending = listViewerOrgs(token.token).then((orgs) => [token.login, ...orgs]);
    pending.catch(() => suggestionCache.delete(token.token));
    suggestionCache.set(token.token, pending);
  }
  return pending;
}

/**
 * Builds the line under the add field that lists the accounts a token can
 * reach and are not in the command yet. Clicking a name adds it. The line
 * fills in when GitHub answers.
 */
function renderReachable(token: GithubToken): HTMLElement {
  const hint = el("p", "opt-step-note");
  reachableAccounts(token).then(
    (accounts) => {
      const free = accounts.filter((a) => !rows.some((r) => r.owner.toLowerCase() === a.toLowerCase()));
      hint.textContent = free.length ? `Also reachable with the token for @${token.login}: ` : "";
      free.forEach((account, i) => {
        if (i > 0) hint.append(", ");
        hint.append(button(account, () => addAccount(account), "opt-link"));
      });
    },
    (err: unknown) => {
      hint.textContent = (err as Error).message;
      hint.classList.add("opt-bad");
    },
  );
  return hint;
}

/**
 * Stops any running GitHub sign-in and hides its panel.
 */
function cancelDeviceFlow(): void {
  deviceRun++;
  byId("cmd-device").hidden = true;
}

/**
 * Runs GitHub's device sign-in for one account: asks Chrome for access to
 * github.com (the sign-in endpoints have no CORS headers), shows the
 * one-time code, then polls until the person approves on GitHub and gives
 * the result to the account.
 */
async function startDeviceFlow(row: OrgRow): Promise<void> {
  const granted = await chrome.permissions.request({ origins: DEVICE_FLOW_PERMISSIONS });
  const panel = byId("cmd-device");
  const status = byId("cmd-device-status");
  const code = byId("cmd-device-code");
  const run = ++deviceRun;
  panel.hidden = false;
  code.textContent = "…";
  status.classList.remove("opt-bad");
  status.textContent = `Signing in for ${row.owner}. Asking GitHub for a code…`;
  /**
   * Shows a sign-in problem in red in the device panel.
   */
  const fail = (message: string): void => {
    status.textContent = message;
    status.classList.add("opt-bad");
  };
  if (!granted) return fail("Signing in needs access to github.com. Allow it, or paste a token instead.");
  let device: DeviceCode;
  try {
    device = await requestDeviceCode(GITHUB_CLIENT_ID);
  } catch (err) {
    return fail((err as Error).message);
  }
  if (run !== deviceRun) return;
  code.textContent = device.user_code;
  status.textContent = `Enter this code on GitHub to sign in for ${row.owner}.`;
  byId("cmd-device-open").onclick = () => {
    void navigator.clipboard.writeText(device.user_code).catch(() => {});
    void chrome.tabs.create({ url: device.verification_uri });
  };
  let interval = device.interval;
  const deadline = Date.now() + device.expires_in * 1000;
  while (run === deviceRun && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, interval * 1000));
    if (run !== deviceRun) return;
    try {
      const poll = await pollDeviceToken(GITHUB_CLIENT_ID, device.device_code);
      if (poll.status === "slow_down") interval = poll.interval;
      if (poll.status === "failed") return fail(poll.message);
      if (poll.status === "done") {
        const viewer = await getViewer(poll.token);
        cancelDeviceFlow();
        applyToken(row, { token: poll.token, login: viewer.login, method: "oauth" });
        return;
      }
    } catch (err) {
      return fail((err as Error).message);
    }
  }
  if (run === deviceRun) fail(SIGN_IN_EXPIRED);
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
  addMessage = "";
  keywordTouched = !!cmd;
  nameTouched = !!cmd;
  cancelDeviceFlow();
  const saved: OwnerTokens = cmd ? await loadCommandTokens(cmd.id) : {};
  rows = (cmd?.github?.owners ?? []).map((o) => newRow(o, saved[o.toLowerCase()] ?? null));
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
  renderRows();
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
  rows = [];
  cancelDeviceFlow();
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
      owners: rows.map((r) => cleanOwner(r.owner)).filter(Boolean),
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
 * Checks the accounts of a GitHub command: each with a working token.
 * Pasted tokens that were not checked yet are checked first. Returns a
 * problem to show, or null.
 */
async function checkRows(): Promise<string | null> {
  for (const row of rows) {
    if (row.editing && row.draft.trim() && !(await checkRow(row))) return `The token for “${row.owner}” did not work.`;
    if (!row.token) return `Connect “${row.owner}” with a GitHub token, or remove it.`;
  }
  return null;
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
 * Says how many of something there are, with the right singular or plural
 * word.
 */
function count(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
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
    show(`Works: ${name} · ${count(discovery.actions.length, "general action")} · an empty search returned ${count(found.items.length, "result")}.`, true);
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
  const problem = validateCommand(cmd, commands, symbol, paletteKeys) ?? (cmd.type === "github" ? await checkRows() : cmd.type === "custom" ? await checkSource(cmd) : null);
  if (problem) {
    error.textContent = problem;
    return;
  }
  error.textContent = "";
  const tokens: OwnerTokens = {};
  if (cmd.type === "github") {
    for (const row of rows) if (row.token) tokens[cleanOwner(row.owner)] = row.token;
  }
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
 * Sets up the Commands tab and keeps it in step with stored commands.
 */
export async function initCommands(): Promise<void> {
  const initial = await loadSettings();
  symbol = initial.commandPrefix;
  paletteKeys = initial.paletteKeys;
  watchSettings((s) => {
    paletteKeys = s.paletteKeys;
    if (s.commandPrefix === symbol) return;
    symbol = s.commandPrefix;
    void renderList();
    void renderBuiltins();
    if (view === "form") renderTry();
  });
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
  byId("cmd-chrome-shortcuts").addEventListener("click", () => void chrome.tabs.create({ url: "chrome://extensions/shortcuts" }));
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
  byId("cmd-device-cancel").addEventListener("click", cancelDeviceFlow);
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
}
