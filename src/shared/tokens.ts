import { readKey } from "./storage";

export interface GithubToken {
  token: string;
  login: string;
  method: "oauth" | "token";
}

export interface GithubCredential extends GithubToken {
  id: string;
}

export type OwnerTokens = Record<string, GithubToken>;

const STORAGE_KEY = "githubTokens";

/**
 * Reads every command's GitHub tokens: per command id, one token per org or
 * user (keyed in lower case). Tokens live in chrome.storage.local, never in
 * sync storage, so they stay on this computer even though the commands
 * themselves sync.
 */
async function loadAll(): Promise<Record<string, OwnerTokens>> {
  const stored = await readKey<unknown>("local", STORAGE_KEY);
  return stored && typeof stored === "object" ? (stored as Record<string, OwnerTokens>) : {};
}

/**
 * Returns every command's tokens, for exporting them with the settings.
 */
export async function loadAllTokens(): Promise<Record<string, OwnerTokens>> {
  return loadAll();
}

/**
 * Replaces every command's tokens at once, such as when importing a
 * settings file.
 */
export async function replaceAllTokens(all: Record<string, OwnerTokens>): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: all });
}

/**
 * Returns the tokens saved for one command, keyed by lower-case owner.
 */
export async function loadCommandTokens(commandId: string): Promise<OwnerTokens> {
  return (await loadAll())[commandId] ?? {};
}

/**
 * Lists, per command, which owners have a token on this computer, for the
 * command list in Settings.
 */
export async function loadTokenOwners(): Promise<Record<string, string[]>> {
  const all = await loadAll();
  return Object.fromEntries(Object.entries(all).map(([id, tokens]) => [id, Object.keys(tokens)]));
}

/**
 * Replaces all tokens of one command with the given owner → token map.
 */
export async function saveCommandTokens(commandId: string, tokens: OwnerTokens): Promise<void> {
  const all = await loadAll();
  all[commandId] = Object.fromEntries(Object.entries(tokens).map(([owner, t]) => [owner.toLowerCase(), t]));
  await chrome.storage.local.set({ [STORAGE_KEY]: all });
}

/**
 * Deletes every token of a command, such as when the command is deleted.
 */
export async function removeCommandTokens(commandId: string): Promise<void> {
  const all = await loadAll();
  delete all[commandId];
  await chrome.storage.local.set({ [STORAGE_KEY]: all });
}
