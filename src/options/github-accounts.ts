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
import { cleanOwner, parseOwners } from "../shared/commands";
import type { GithubToken, OwnerTokens } from "../shared/tokens";
import { el } from "../shared/dom";
import { webLink } from "../shared/link-rules";
import { button, byId } from "./dom";

interface OrgRow {
  owner: string;
  token: GithubToken | null;
  editing: boolean;
  draft: string;
  message: string;
  bad: boolean;
}/**
 * What the account rows need from the editor around them.
 */
export interface AccountRowsOptions {
  onFirstAdded(owner: string): void;
}

/**
 * The account rows of a GitHub command and the calls the editor makes on them.
 */
export interface AccountRows {
  load(owners: string[], saved: OwnerTokens): void;
  render(): void;
  owners(): string[];
  tokens(): OwnerTokens;
  check(): Promise<string | null>;
  cancel(): void;
  clear(): void;
}

/**
 * Creates the GitHub account rows of the command editor: one row per org or
 * user with its token, the row for adding one, and GitHub's device
 * sign-in. The rows draw into the Accounts list of the editor.
 */
export function createAccountRows(options: AccountRowsOptions): AccountRows {
  let rows: OrgRow[] = [];
  let addMessage = "";
  let deviceRun = 0;
  const suggestionCache = new Map<string, Promise<string[]>>();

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
      if (rows.length === 1) options.onFirstAdded(owner);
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
    const hint = el("p", "opt-step-note opt-reach-note");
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
   * the result to the account. The sign-in page GitHub names opens only
   * when it is a web page (see webLink).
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
      const link = webLink(device.verification_uri);
      if (link) void chrome.tabs.create({ url: link });
      else fail("GitHub sent a sign-in address that is not a web page, so it was not opened.");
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

  return {
    /**
     * Replaces the rows with one per owner, holding the token saved for it,
     * and clears any message from the add row.
     */
    load(owners, saved) {
      addMessage = "";
      rows = owners.map((o) => newRow(o, saved[o.toLowerCase()] ?? null));
    },
    render: renderRows,
    /**
     * Lists the cleaned account names, skipping empty ones.
     */
    owners: () => rows.map((r) => cleanOwner(r.owner)).filter(Boolean),
    /**
     * Collects the token of each account that has one, by account name.
     */
    tokens() {
      const tokens: OwnerTokens = {};
      for (const row of rows) if (row.token) tokens[cleanOwner(row.owner)] = row.token;
      return tokens;
    },
    check: checkRows,
    cancel: cancelDeviceFlow,
    /**
     * Forgets all rows and stops any sign-in.
     */
    clear() {
      rows = [];
      cancelDeviceFlow();
    },
  };
}
