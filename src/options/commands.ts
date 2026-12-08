import { loadAccounts, watchAccounts, type GithubAccount } from "../shared/accounts";
import {
  loadCommands,
  newCommandId,
  parseOwners,
  saveCommands,
  validateCommand,
  watchCommands,
  type CommandConfig,
  type CommandType,
} from "../shared/commands";
import { listViewerOrgs } from "../shared/github-api";
import { openTokenForm } from "./accounts";
import { button, byId, el } from "./dom";

let commands: CommandConfig[] = [];
let accounts: GithubAccount[] = [];
let editing: CommandConfig | null = null;
let folderNames = new Map<string, string>();
const suggestionCache = new Map<string, Promise<string[]>>();

/**
 * Summarises what a command searches, for its row in the list.
 */
function describe(cmd: CommandConfig): string {
  if (cmd.type === "github") {
    const account = accounts.find((a) => a.id === cmd.github?.accountId);
    const who = account ? account.label : "no account";
    return `GitHub · ${cmd.github?.owners.join(", ") ?? ""} · ${who}`;
  }
  const names = (cmd.bookmarks?.folderIds ?? []).map((id) => folderNames.get(id) ?? "Missing folder");
  return `Bookmarks · ${names.join(", ")}`;
}

/**
 * Draws the list of commands with an Edit button on each and an Add
 * button at the bottom.
 */
function renderList(): void {
  const list = byId("commands-list");
  list.textContent = "";
  for (const cmd of commands) {
    const row = el("div", "opt-row");
    const text = el("span", "opt-text");
    const title = el("span", "opt-label");
    title.append(el("kbd", "opt-kbd", `/${cmd.prefix}`), document.createTextNode(` ${cmd.label}`));
    text.append(title, el("span", "opt-note", describe(cmd)));
    row.append(text, button("Edit", () => openEditor(cmd)));
    list.append(row);
  }
  const add = el("div", "opt-row opt-add-row");
  add.append(
    el("span", "opt-note", commands.length ? "" : "No commands yet."),
    button("Add command", () => openEditor(null), "opt-button opt-primary"),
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
  const walk = (nodes: chrome.bookmarks.BookmarkTreeNode[], depth: number): void => {
    for (const n of nodes) {
      if (n.url) continue;
      if (n.title) {
        const label = el("label", "opt-tree-row");
        label.style.paddingLeft = `${depth * 18}px`;
        const box2 = el("input");
        box2.type = "checkbox";
        box2.value = n.id;
        box2.checked = selected.includes(n.id);
        label.append(box2, document.createTextNode(n.title));
        box.append(label);
      }
      if (n.children) walk(n.children, n.title ? depth + 1 : depth);
    }
  };
  walk(tree, 0);
}

/**
 * Fills the account picker, keeping the command's account selected, or the
 * first account otherwise. With no accounts yet, shows an "Add GitHub
 * account" button in its place instead of an empty, disabled list.
 */
function renderAccountSelect(selectedId: string): void {
  const select = byId<HTMLSelectElement>("cmd-account");
  const add = byId<HTMLButtonElement>("cmd-add-account");
  select.textContent = "";
  select.hidden = accounts.length === 0;
  add.hidden = accounts.length > 0;
  if (accounts.length === 0) return;
  for (const a of accounts) {
    const opt = el("option", "", `${a.label} (@${a.login})`);
    opt.value = a.id;
    select.append(opt);
  }
  select.value = accounts.some((a) => a.id === selectedId) ? selectedId : accounts[0].id;
}

/**
 * Shows the orgs the chosen account belongs to, plus its own user, as
 * chips that add or remove themselves from the owner list.
 */
async function renderSuggestions(): Promise<void> {
  const box = byId("cmd-owner-suggestions");
  const account = accounts.find((a) => a.id === byId<HTMLSelectElement>("cmd-account").value);
  box.textContent = "";
  if (!account) return;
  let pending = suggestionCache.get(account.id);
  if (!pending) {
    pending = listViewerOrgs(account.token).then((orgs) => [account.login, ...orgs]);
    suggestionCache.set(account.id, pending);
  }
  let names: string[];
  try {
    names = await pending;
  } catch (err) {
    suggestionCache.delete(account.id);
    box.append(el("span", "opt-note opt-bad", (err as Error).message));
    return;
  }
  const input = byId<HTMLInputElement>("cmd-owners");
  const draw = (): void => {
    box.textContent = "";
    const current = parseOwners(input.value).map((o) => o.toLowerCase());
    for (const name of names) {
      const chip = button(name, () => {
        const owners = parseOwners(input.value);
        const next = current.includes(name.toLowerCase())
          ? owners.filter((o) => o.toLowerCase() !== name.toLowerCase())
          : [...owners, name];
        input.value = next.join(", ");
        draw();
      }, "opt-chip");
      chip.setAttribute("aria-pressed", String(current.includes(name.toLowerCase())));
      box.append(chip);
    }
  };
  input.oninput = draw;
  draw();
}

/**
 * Shows the fields for the chosen command type and hides the others.
 */
function showTypeFields(type: CommandType): void {
  for (const section of byId("command-editor").querySelectorAll<HTMLElement>("[data-type]")) {
    section.hidden = section.dataset.type !== type;
  }
}

/**
 * Opens the editor for an existing command, or for a new one when given
 * null.
 */
function openEditor(cmd: CommandConfig | null): void {
  editing = cmd;
  const form = byId<HTMLFormElement>("command-editor");
  const draft: CommandConfig = cmd ?? { id: "", prefix: "", label: "", type: "github", github: { accountId: "", owners: [] } };
  byId<HTMLInputElement>("cmd-prefix").value = draft.prefix;
  byId<HTMLInputElement>("cmd-label").value = draft.label;
  for (const radio of form.querySelectorAll<HTMLInputElement>("input[name=type]")) radio.checked = radio.value === draft.type;
  byId<HTMLInputElement>("cmd-owners").value = draft.github?.owners.join(", ") ?? "";
  renderAccountSelect(draft.github?.accountId ?? "");
  void renderSuggestions();
  void renderFolders(draft.bookmarks?.folderIds ?? []);
  showTypeFields(draft.type);
  byId("cmd-delete").hidden = !cmd;
  byId("cmd-error").textContent = "";
  form.hidden = false;
  form.scrollIntoView({ block: "nearest", behavior: "smooth" });
  byId<HTMLInputElement>("cmd-prefix").focus();
}

/**
 * Hides the editor without saving.
 */
function closeEditor(): void {
  editing = null;
  byId<HTMLFormElement>("command-editor").hidden = true;
}

/**
 * Reads the editor's fields into a command.
 */
function readDraft(): CommandConfig {
  const form = byId<HTMLFormElement>("command-editor");
  const type = (form.querySelector<HTMLInputElement>("input[name=type]:checked")?.value ?? "github") as CommandType;
  const cmd: CommandConfig = {
    id: editing?.id ?? newCommandId(),
    prefix: byId<HTMLInputElement>("cmd-prefix").value.trim().replace(/^\//, "").toLowerCase(),
    label: byId<HTMLInputElement>("cmd-label").value.trim(),
    type,
  };
  if (type === "github") {
    cmd.github = {
      accountId: byId<HTMLSelectElement>("cmd-account").value,
      owners: parseOwners(byId<HTMLInputElement>("cmd-owners").value),
    };
  } else {
    const checked = byId("cmd-folders").querySelectorAll<HTMLInputElement>("input:checked");
    cmd.bookmarks = { folderIds: [...checked].map((c) => c.value) };
  }
  return cmd;
}

/**
 * Validates and saves the command in the editor, replacing the one being
 * edited or adding it to the end.
 */
async function submit(e: SubmitEvent): Promise<void> {
  e.preventDefault();
  const cmd = readDraft();
  if (!cmd.label) cmd.label = cmd.prefix;
  const problem = validateCommand(cmd, commands);
  if (problem) {
    byId("cmd-error").textContent = problem;
    return;
  }
  const next = editing ? commands.map((c) => (c.id === cmd.id ? cmd : c)) : [...commands, cmd];
  await saveCommands(next);
  closeEditor();
}

/**
 * Deletes the command being edited after asking.
 */
async function remove(): Promise<void> {
  if (!editing || !confirm(`Delete /${editing.prefix}?`)) return;
  await saveCommands(commands.filter((c) => c.id !== editing?.id));
  closeEditor();
}

/**
 * Sets up the commands section and keeps it in step with stored commands
 * and accounts.
 */
export async function initCommands(): Promise<void> {
  [commands, accounts] = await Promise.all([loadCommands(), loadAccounts()]);
  await loadFolders();
  renderList();
  watchCommands((next) => {
    commands = next;
    renderList();
  });
  watchAccounts((next) => {
    const added = next.find((a) => !accounts.some((o) => o.id === a.id));
    accounts = next;
    suggestionCache.clear();
    renderList();
    const editor = byId("command-editor");
    if (!editor.hidden) {
      renderAccountSelect(added?.id ?? byId<HTMLSelectElement>("cmd-account").value);
      void renderSuggestions();
      if (added) editor.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  });
  const form = byId<HTMLFormElement>("command-editor");
  form.addEventListener("submit", (e) => void submit(e));
  byId("cmd-type").addEventListener("change", (e) => showTypeFields((e.target as HTMLInputElement).value as CommandType));
  byId("cmd-account").addEventListener("change", () => void renderSuggestions());
  byId("cmd-add-account").addEventListener("click", openTokenForm);
  byId("cmd-cancel").addEventListener("click", closeEditor);
  byId("cmd-delete").addEventListener("click", () => void remove());
}
