import { loadAccounts, newAccountId, saveAccounts, watchAccounts, type GithubAccount } from "../shared/accounts";
import {
  DEVICE_FLOW_PERMISSIONS,
  GITHUB_CLIENT_ID,
  getViewer,
  pollDeviceToken,
  requestDeviceCode,
  type DeviceCode,
} from "../shared/github-api";
import { clearRepoCache } from "../background/github/repos";
import { button, byId, el } from "./dom";

let deviceRun = 0;

/**
 * Adds an account, or replaces the token of an existing account for the
 * same GitHub user and sign-in method, then drops its cached repo lists so
 * they are fetched again with the new token.
 */
async function upsertAccount(label: string, login: string, token: string, method: GithubAccount["method"]): Promise<void> {
  const accounts = await loadAccounts();
  const existing = accounts.find((a) => a.login.toLowerCase() === login.toLowerCase() && a.method === method);
  if (existing) {
    existing.token = token;
    existing.label = label || existing.label;
    await clearRepoCache(existing.id);
  } else {
    accounts.push({ id: newAccountId(), label: label || login, login, token, method });
  }
  await saveAccounts(accounts);
}

/**
 * Draws one account row with its Test and Remove buttons.
 */
function accountRow(account: GithubAccount): HTMLElement {
  const row = el("div", "opt-row");
  const text = el("span", "opt-text");
  text.append(
    el("span", "opt-label", account.label),
    el("span", "opt-note", `@${account.login} · ${account.method === "oauth" ? "Signed in with GitHub" : "Personal access token"}`),
  );
  const status = el("span", "opt-note opt-status");
  const buttons = el("span", "opt-buttons");
  buttons.append(
    button("Test", async () => {
      status.textContent = "Checking…";
      status.classList.remove("opt-bad");
      try {
        const viewer = await getViewer(account.token);
        status.textContent = viewer.scopes.length ? `Works · ${viewer.scopes.join(", ")}` : "Works";
        await clearRepoCache(account.id);
      } catch (err) {
        status.textContent = (err as Error).message;
        status.classList.add("opt-bad");
      }
    }),
    button("Remove", async () => {
      if (!confirm(`Remove the GitHub account “${account.label}”? Commands that use it stop working until you pick another account.`)) return;
      await saveAccounts((await loadAccounts()).filter((a) => a.id !== account.id));
      await clearRepoCache(account.id);
    }, "opt-button opt-danger"),
  );
  row.append(text, status, buttons);
  return row;
}

/**
 * Draws the account list with the buttons that add a new account.
 */
function renderAccounts(accounts: GithubAccount[]): void {
  const list = byId("accounts-list");
  list.textContent = "";
  for (const account of accounts) list.append(accountRow(account));
  const add = el("div", "opt-row opt-add-row");
  const note = el("span", "opt-note", accounts.length ? "" : "No GitHub accounts yet.");
  const buttons = el("span", "opt-buttons");
  if (GITHUB_CLIENT_ID) buttons.append(button("Sign in with GitHub", () => void startDeviceFlow(), "opt-button opt-primary"));
  buttons.append(button("Add token", openTokenForm));
  add.append(note, buttons);
  list.append(add);
}

/**
 * Shows the paste-a-token form and scrolls to it, so it also works when
 * opened from the command editor further up the page.
 */
export function openTokenForm(): void {
  cancelDeviceFlow();
  const form = byId<HTMLFormElement>("token-form");
  form.reset();
  byId("token-error").textContent = "";
  form.hidden = false;
  form.scrollIntoView({ block: "center", behavior: "smooth" });
  byId<HTMLInputElement>("token-label").focus({ preventScroll: true });
}

/**
 * Checks a pasted token against GitHub and saves it as an account.
 */
async function submitToken(e: SubmitEvent): Promise<void> {
  e.preventDefault();
  const error = byId("token-error");
  const token = byId<HTMLInputElement>("token-value").value.trim();
  const label = byId<HTMLInputElement>("token-label").value.trim();
  if (!token) {
    error.textContent = "Paste a token.";
    return;
  }
  error.textContent = "Checking…";
  try {
    const viewer = await getViewer(token);
    await upsertAccount(label, viewer.login, token, "token");
    byId<HTMLFormElement>("token-form").hidden = true;
  } catch (err) {
    error.textContent = (err as Error).message;
  }
}

/**
 * Stops any running device sign-in and hides its panel.
 */
function cancelDeviceFlow(): void {
  deviceRun++;
  byId("device-panel").hidden = true;
}

/**
 * Runs GitHub's device sign-in: asks Chrome for access to github.com (the
 * sign-in endpoints have no CORS headers), shows the one-time code, then
 * polls until the person approves on GitHub and saves the token.
 */
async function startDeviceFlow(): Promise<void> {
  const granted = await chrome.permissions.request({ origins: DEVICE_FLOW_PERMISSIONS });
  byId<HTMLFormElement>("token-form").hidden = true;
  const panel = byId("device-panel");
  const error = byId("device-error");
  const status = byId("device-status");
  const code = byId("device-code");
  const run = ++deviceRun;
  panel.hidden = false;
  error.textContent = "";
  code.textContent = "…";
  status.textContent = "Asking GitHub for a code…";
  if (!granted) {
    error.textContent = "Signing in needs access to github.com. Allow it, or add a token instead.";
    return;
  }
  let device: DeviceCode;
  try {
    device = await requestDeviceCode(GITHUB_CLIENT_ID);
  } catch (err) {
    error.textContent = (err as Error).message;
    return;
  }
  if (run !== deviceRun) return;
  code.textContent = device.user_code;
  status.textContent = "Waiting for you to approve on GitHub…";
  byId("device-open").onclick = () => {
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
      if (poll.status === "failed") {
        error.textContent = poll.message;
        return;
      }
      if (poll.status === "done") {
        status.textContent = "Approved. Saving…";
        const viewer = await getViewer(poll.token);
        await upsertAccount("", viewer.login, poll.token, "oauth");
        cancelDeviceFlow();
        return;
      }
    } catch (err) {
      error.textContent = (err as Error).message;
      return;
    }
  }
  if (run === deviceRun) error.textContent = "The sign-in code expired. Start again.";
}

/**
 * Sets up the GitHub accounts section and keeps it in step with stored
 * accounts.
 */
export async function initAccounts(): Promise<void> {
  renderAccounts(await loadAccounts());
  watchAccounts(renderAccounts);
  byId<HTMLFormElement>("token-form").addEventListener("submit", (e) => void submitToken(e));
  byId("token-cancel").addEventListener("click", () => {
    byId<HTMLFormElement>("token-form").hidden = true;
  });
  byId("device-cancel").addEventListener("click", cancelDeviceFlow);
}
