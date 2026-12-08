export interface GithubAccount {
  id: string;
  label: string;
  login: string;
  token: string;
  method: "oauth" | "token";
}

const STORAGE_KEY = "githubAccounts";

/**
 * Reads the GitHub accounts. They live in chrome.storage.local, never in
 * sync storage, so tokens stay on this computer.
 */
export async function loadAccounts(): Promise<GithubAccount[]> {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const list = stored[STORAGE_KEY];
  return Array.isArray(list) ? (list as GithubAccount[]) : [];
}

/**
 * Saves the full list of GitHub accounts.
 */
export async function saveAccounts(accounts: GithubAccount[]): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: accounts });
}

/**
 * Creates a random id for a new account, so commands keep pointing at it
 * when its label or token changes.
 */
export function newAccountId(): string {
  return `acct-${crypto.randomUUID()}`;
}

/**
 * Calls back with the new account list whenever it changes, and returns an
 * unsubscribe function.
 */
export function watchAccounts(callback: (accounts: GithubAccount[]) => void): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string): void => {
    if (area === "local" && STORAGE_KEY in changes) {
      const next = changes[STORAGE_KEY].newValue;
      callback(Array.isArray(next) ? (next as GithubAccount[]) : []);
    }
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
