import { fetchOwnerRepos, type RepoSummary } from "../../shared/github-api";
import type { GithubCredential } from "../../shared/tokens";

interface CacheEntry {
  fetchedAt: number;
  repos: RepoSummary[];
}

const KEY_PREFIX = "ghRepos:";
const inflight = new Map<string, Promise<RepoSummary[]>>();

/**
 * Builds the storage key for one command's view of one owner's repos. The
 * cache is per command because each command has its own token, which may
 * see different repos.
 */
function cacheKey(commandId: string, owner: string): string {
  return `${KEY_PREFIX}${commandId}:${owner.toLowerCase()}`;
}

/**
 * Downloads an owner's repos and stores them, sharing one request between
 * callers that ask at the same time.
 */
function refresh(cred: GithubCredential, owner: string): Promise<RepoSummary[]> {
  const key = cacheKey(cred.id, owner);
  let pending = inflight.get(key);
  if (!pending) {
    pending = fetchOwnerRepos(cred.token, owner, cred.login)
      .then(async (repos) => {
        await chrome.storage.local.set({ [key]: { fetchedAt: Date.now(), repos } satisfies CacheEntry });
        return repos;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, pending);
  }
  return pending;
}

/**
 * Returns an owner's repos from the local cache when there is one,
 * refreshing it in the background once it is older than maxAgeMs (the
 * command's "Update repo list" setting), and downloads them first when
 * nothing is cached yet.
 */
export async function getRepos(cred: GithubCredential, owner: string, maxAgeMs: number): Promise<RepoSummary[]> {
  const key = cacheKey(cred.id, owner);
  const cached = (await chrome.storage.local.get(key))[key] as CacheEntry | undefined;
  if (cached) {
    if (Date.now() - cached.fetchedAt > maxAgeMs) void refresh(cred, owner).catch(() => {});
    return cached.repos;
  }
  return refresh(cred, owner);
}

/**
 * Returns an owner's cached repos without touching the network, or null
 * when nothing is cached yet.
 */
export async function getCachedRepos(commandId: string, owner: string): Promise<RepoSummary[] | null> {
  const key = cacheKey(commandId, owner);
  const cached = (await chrome.storage.local.get(key))[key] as CacheEntry | undefined;
  return cached?.repos ?? null;
}

/**
 * Deletes cached repo lists, for one command or all of them, so the next
 * search downloads fresh ones.
 */
export async function clearRepoCache(commandId?: string): Promise<void> {
  const all = await chrome.storage.local.get(null);
  const prefix = commandId ? `${KEY_PREFIX}${commandId}:` : KEY_PREFIX;
  const keys = Object.keys(all).filter((k) => k.startsWith(prefix));
  if (keys.length) await chrome.storage.local.remove(keys);
}
