import {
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

let commands: CommandConfig[] = [];
let tokenOwners: Record<string, string[]> = {};
let editing: CommandConfig | null = null;
let rows: OrgRow[] = [];
let deviceRun = 0;
let shortcut: string | undefined;
let recording = false;
let folderNames = new Map<string, string>();
const TYPE_TITLES: Record<CommandType, string> = { github: "GitHub command", bookmarks: "Bookmark command", custom: "Custom source command" };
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
 * Summarises what a command searches, for its row in the list, and points
 * out orgs that still need a token on this computer.
 */
function describe(cmd: CommandConfig): string {
  if (cmd.type === "github") {
    const missing = missingTokens(cmd);
    const note = missing.length ? ` · needs a token for ${missing.join(", ")}` : "";
    return `GitHub · ${cmd.github?.owners.join(", ") ?? ""}${note}`;
  }
  if (cmd.type === "custom") return `Custom source · ${cmd.custom?.url ?? ""}`;
  const names = (cmd.bookmarks?.folderIds ?? []).map((id) => folderNames.get(id) ?? "Missing folder");
  return `Bookmarks · ${names.join(", ")}`;
}

/**
 * Draws the list of commands with an Edit button on each and an Add
 * button at the bottom.
 */
let symbol: string = DEFAULT_COMMAND_PREFIX;

async function renderList(): Promise<void> {
  tokenOwners = await loadTokenOwners();
  const list = byId("commands-list");
  list.textContent = "";
  for (const cmd of commands) {
    const row = el("div", "opt-row");
    const text = el("span", "opt-text");
    const title = el("span", "opt-label");
    title.append(el("kbd", "opt-kbd", commandText(symbol, cmd.prefix)), document.createTextNode(` ${cmd.label}`));
    if (cmd.shortcut) title.append(" ", el("kbd", "opt-kbd", formatShortcut(cmd.shortcut, IS_MAC)));
    const note = el("span", "opt-note", describe(cmd));
    if (cmd.type === "github" && missingTokens(cmd).length) note.classList.add("opt-bad");
    text.append(title, note);
    row.append(text, button("Edit", () => void openEditor(cmd)));
    list.append(row);
  }
  const add = el("div", "opt-row opt-add-row");
  add.append(
    el("span", "opt-note", commands.length ? "" : "No commands yet."),
    button("Add command", () => void openEditor(null), "opt-button opt-primary"),
  );
  list.append(add);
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
 * Draws the folder picker as an indented tree of checkboxes, with the
 * command's folders ticked.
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
        label.append(check, document.createTextNode(n.title));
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
 * Creates an org row, starting with the given token or, when there is
 * none, with the token field open.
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
 * Draws one org row: the org name, whose token it uses, and the token
 * field when the token is being added or changed.
 */
function renderRow(row: OrgRow): HTMLElement {
  const box = el("div", "opt-org");
  const line = el("div", "opt-org-line");
  const name = el("input", "opt-input opt-org-name");
  name.value = row.owner;
  name.placeholder = "org or user";
  name.spellcheck = false;
  name.autocomplete = "off";
  name.setAttribute("aria-label", "GitHub org or user");
  const hint = row.owner || !row.token ? null : renderReachable(row, row.token, name);
  name.addEventListener("input", () => {
    row.owner = name.value.trim();
    if (hint) hint.hidden = row.owner !== "";
  });
  const status = el("span", "opt-note opt-org-token", row.token ? `Token for @${row.token.login}` : "No token");
  if (!row.token) status.classList.add("opt-bad");
  line.append(name, status);
  if (!row.editing) {
    line.append(button(row.token ? "Change token" : "Add token", () => {
      row.editing = true;
      renderRows();
    }));
  }
  line.append(button("Remove", () => {
    rows = rows.filter((r) => r !== row);
    renderRows();
  }, "opt-button opt-danger"));
  box.append(line);
  if (hint) box.append(hint);
  if (row.editing) {
    const edit = el("div", "opt-org-edit");
    const input = el("input", "opt-input opt-wide");
    input.type = "password";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.placeholder = "Paste a token: ghp_… or github_pat_…";
    input.value = row.draft;
    input.setAttribute("aria-label", `GitHub token for ${row.owner || "this org"}`);
    input.addEventListener("input", () => {
      row.draft = input.value;
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        void checkRow(row);
      }
    });
    edit.append(input, button("Check", () => void checkRow(row)));
    if (GITHUB_CLIENT_ID) edit.append(button("Sign in with GitHub", () => void startDeviceFlow(row)));
    if (row.token) {
      edit.append(button("Cancel", () => {
        row.editing = false;
        row.draft = "";
        row.message = "";
        renderRows();
      }));
    }
    box.append(edit);
  }
  if (row.message) {
    const msg = el("span", "opt-note", row.message);
    if (row.bad) msg.classList.add("opt-bad");
    box.append(msg);
  }
  return box;
}

/**
 * Redraws all org rows.
 */
function renderRows(): void {
  const box = byId("cmd-orgs");
  box.textContent = "";
  for (const row of rows) box.append(renderRow(row));
}

/**
 * Adds an empty org row that reuses the token of the last row that has
 * one, and focuses its name field.
 */
function addRow(owner = "", token?: GithubToken | null): void {
  const reuse = token !== undefined ? token : ([...rows].reverse().find((r) => r.token)?.token ?? null);
  rows.push(newRow(owner, reuse));
  renderRows();
  if (!owner) byId("cmd-orgs").querySelector<HTMLInputElement>(".opt-org:last-child .opt-org-name")?.focus();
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
 * Builds the line under a new, still empty org row that lists the
 * accounts its token can reach and are not in the command yet. Clicking
 * a name fills it into the row's name field. The line fills in when
 * GitHub answers and hides once a name is typed.
 */
function renderReachable(row: OrgRow, token: GithubToken, name: HTMLInputElement): HTMLElement {
  const hint = el("div", "opt-note opt-reachable", "Looking up what this token can reach…");
  reachableAccounts(token).then(
    (accounts) => {
      const free = accounts.filter((a) => !rows.some((r) => r !== row && r.owner.toLowerCase() === a.toLowerCase()));
      hint.textContent = free.length ? `Available with the token for @${token.login}: ` : "";
      free.forEach((account, i) => {
        if (i > 0) hint.append(", ");
        hint.append(
          button(account, () => {
            name.value = account;
            row.owner = account;
            hint.hidden = true;
            name.focus();
          }, "opt-link"),
        );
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
 * Runs GitHub's device sign-in for one org row: asks Chrome for access to
 * github.com (the sign-in endpoints have no CORS headers), shows the
 * one-time code, then polls until the person approves on GitHub and gives
 * the result to the row.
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
  status.textContent = `Signing in for ${row.owner || "this org"}. Asking GitHub for a code…`;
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
  status.textContent = `Enter this code on GitHub to sign in for ${row.owner || "this org"}.`;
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
 * Shows the fields for the chosen command type and hides the others, and
 * starts a GitHub command with one empty org row.
 */
function showTypeFields(type: CommandType): void {
  for (const section of byId("command-editor").querySelectorAll<HTMLElement>("[data-type]")) {
    section.hidden = section.dataset.type !== type;
  }
  if (type === "github" && rows.length === 0) addRow();
}

/**
 * Opens the editor for an existing command, or for a new one when given
 * null, with one row per org holding the token saved for it. The type can
 * only be chosen for a new command; an existing one names it in the
 * editor's header instead.
 */
async function openEditor(cmd: CommandConfig | null): Promise<void> {
  editing = cmd;
  cancelDeviceFlow();
  const saved: OwnerTokens = cmd ? await loadCommandTokens(cmd.id) : {};
  rows = (cmd?.github?.owners ?? []).map((o) => newRow(o, saved[o.toLowerCase()] ?? null));
  const form = byId<HTMLFormElement>("command-editor");
  const draft: CommandConfig = cmd ?? { id: "", prefix: "", label: "", type: "github", github: { owners: [], refresh: DEFAULT_REFRESH } };
  const refresh = draft.github?.refresh ?? DEFAULT_REFRESH;
  for (const radio of form.querySelectorAll<HTMLInputElement>("input[name=refresh]")) radio.checked = radio.value === refresh;
  byId<HTMLInputElement>("cmd-archived").checked = draft.github?.includeArchived === true;
  const layout = draft.bookmarks?.grouped ? "grouped" : "flat";
  for (const radio of form.querySelectorAll<HTMLInputElement>("input[name=bmLayout]")) radio.checked = radio.value === layout;
  byId<HTMLInputElement>("cmd-prefix").value = draft.prefix;
  byId<HTMLInputElement>("cmd-label").value = draft.label;
  for (const radio of form.querySelectorAll<HTMLInputElement>("input[name=type]")) radio.checked = radio.value === draft.type;
  byId("cmd-type").hidden = !!cmd;
  form.querySelector("details.opt-help")?.removeAttribute("open");
  byId("cmd-title").textContent = !cmd ? "New command" : TYPE_TITLES[cmd.type];
  byId<HTMLInputElement>("cmd-source-url").value = draft.custom?.url ?? "";
  byId<HTMLInputElement>("cmd-source-token").value = saved[SOURCE_TOKEN_OWNER]?.token ?? "";
  const result = byId("cmd-source-result");
  result.textContent = "Check that the source answers before saving.";
  result.classList.remove("opt-good", "opt-bad");
  shortcut = draft.shortcut;
  stopRecording();
  renderRows();
  void renderFolders(draft.bookmarks?.folderIds ?? []);
  showTypeFields(draft.type);
  byId("cmd-delete").hidden = !cmd;
  byId("cmd-error").textContent = "";
  form.hidden = false;
  form.scrollIntoView({ block: "nearest", behavior: "smooth" });
  byId<HTMLInputElement>("cmd-prefix").focus();
}

/**
 * Shows the command's shortcut on the record button, or what to do while
 * recording, and shows Clear only when there is a shortcut.
 */
function renderShortcut(): void {
  const button = byId<HTMLButtonElement>("cmd-shortcut");
  button.classList.toggle("is-recording", recording);
  button.setAttribute("aria-pressed", String(recording));
  button.textContent = recording ? "Press keys… (esc to cancel)" : shortcut ? formatShortcut(shortcut, IS_MAC) : "Record shortcut";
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
  const problem = shortcutProblem(pressed, editing?.id ?? "", commands, symbol);
  if (problem || !pressed) {
    error.textContent = pressed && problem ? problem.replace(/^That shortcut/, formatShortcut(pressed, IS_MAC)) : (problem ?? "");
    return;
  }
  error.textContent = "";
  shortcut = pressed;
  stopRecording();
}

/**
 * Hides the editor without saving.
 */
function closeEditor(): void {
  editing = null;
  rows = [];
  cancelDeviceFlow();
  byId<HTMLFormElement>("command-editor").hidden = true;
}

/**
 * Reads the editor's fields into a command.
 */
function readDraft(): CommandConfig {
  const form = byId<HTMLFormElement>("command-editor");
  const type = editing?.type ?? ((form.querySelector<HTMLInputElement>("input[name=type]:checked")?.value ?? "github") as CommandType);
  const cmd: CommandConfig = {
    id: editing?.id ?? newCommandId(),
    prefix: byId<HTMLInputElement>("cmd-prefix").value.trim().replace(/^\//, "").toLowerCase(),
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
 * Checks the org rows of a GitHub command: valid, unique names, each with
 * a working token. Pasted tokens that were not checked yet are checked
 * first. Returns a problem to show, or null.
 */
async function checkRows(): Promise<string | null> {
  const seen = new Set<string>();
  for (const row of rows) {
    const owner = cleanOwner(row.owner);
    if (!owner) continue;
    if (parseOwners(owner).length !== 1) return `“${owner}” is not a valid GitHub org or user name.`;
    if (seen.has(owner.toLowerCase())) return `“${owner}” is listed twice.`;
    seen.add(owner.toLowerCase());
    if (row.editing && row.draft.trim() && !(await checkRow(row))) return `The token for “${owner}” did not work.`;
    if (!row.token) return `Add a GitHub token for “${owner}”.`;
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
 * Tries the custom source in the editor without saving: asks Chrome for
 * access to its site (first, while the click still counts as the user's),
 * fetches its discovery response with the token, runs one empty search,
 * and says what came back, or what went wrong, in red.
 */
async function testSource(): Promise<void> {
  const result = byId("cmd-source-result");
  /**
   * Shows the test's outcome under the token.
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
  show("Testing…", true);
  try {
    const discovery = parseDiscovery(await sourceFetch(url, token, "The source"), url);
    const search = new URL(discovery.searchUrl);
    search.searchParams.set("q", "");
    search.searchParams.set("limit", "50");
    const found = parseSearch(await sourceFetch(search.href, token, "The search"), url, 50);
    const name = discovery.name ? `“${discovery.name}”` : "The source";
    show(`Works: ${name} · ${count(discovery.actions.length, "general action")} · an empty search returned ${count(found.items.length, "result")}.`, true);
  } catch (err) {
    show((err as Error).message, false);
  }
}

/**
 * Validates and saves the command in the editor, together with the token
 * of each of its orgs, and drops its cached repo lists so they are fetched
 * again with those tokens.
 */
async function submit(e: SubmitEvent): Promise<void> {
  e.preventDefault();
  const error = byId("cmd-error");
  const cmd = readDraft();
  if (!cmd.label) cmd.label = cmd.prefix;
  const problem = validateCommand(cmd, commands, symbol) ?? (cmd.type === "github" ? await checkRows() : cmd.type === "custom" ? await checkSource(cmd) : null);
  if (problem) {
    error.textContent = problem;
    return;
  }
  error.textContent = "";
  const tokens: OwnerTokens = {};
  if (cmd.type === "github") {
    for (const row of rows) if (row.owner.trim() && row.token) tokens[cleanOwner(row.owner)] = row.token;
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
  closeEditor();
  await renderList();
}

/**
 * Deletes the command being edited after asking, together with its tokens
 * and cached repo lists.
 */
async function remove(): Promise<void> {
  const cmd = editing;
  if (!cmd || !confirm(`Delete /${cmd.prefix}?`)) return;
  await saveCommands(commands.filter((c) => c.id !== cmd.id));
  await removeCommandTokens(cmd.id);
  await request({ type: "clearRepoCache", commandId: cmd.id });
  closeEditor();
}

/**
 * Sets up the commands section and keeps it in step with stored commands.
 */
export async function initCommands(): Promise<void> {
  symbol = (await loadSettings()).commandPrefix;
  watchSettings((s) => {
    if (s.commandPrefix === symbol) return;
    symbol = s.commandPrefix;
    void renderList();
  });
  commands = await loadCommands();
  await loadFolders();
  await renderList();
  watchCommands((next) => {
    commands = next;
    void renderList();
  });
  const form = byId<HTMLFormElement>("command-editor");
  form.addEventListener("submit", (e) => void submit(e));
  byId("cmd-type").addEventListener("change", (e) => showTypeFields((e.target as HTMLInputElement).value as CommandType));
  byId("cmd-folders").addEventListener("change", syncFolderTree);
  byId("cmd-device-cancel").addEventListener("click", cancelDeviceFlow);
  byId("cmd-add-org").addEventListener("click", () => addRow());
  byId("cmd-source-test").addEventListener("click", () => void testSource());
  byId("cmd-cancel").addEventListener("click", closeEditor);
  byId("cmd-delete").addEventListener("click", () => void remove());
  const record = byId<HTMLButtonElement>("cmd-shortcut");
  record.addEventListener("click", () => (recording ? stopRecording() : startRecording()));
  record.addEventListener("keydown", onShortcutKey);
  record.addEventListener("blur", () => recording && stopRecording());
  byId("cmd-shortcut-clear").addEventListener("click", () => {
    shortcut = undefined;
    renderShortcut();
  });
}
