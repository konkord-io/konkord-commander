import type { GithubAccount } from "../../shared/accounts";
import { fetchOwnerRepos, type RepoSummary } from "../../shared/github-api";

interface CacheEntry {
  fetchedAt: number;
  repos: RepoSummary[];
}

const TTL_MS = 15 * 60 * 1000;
const KEY_PREFIX = "ghRepos:";
const inflight = new Map<string, Promise<RepoSummary[]>>();

/**
 * Builds the storage key for one account's view of one owner's repos.
 */
function cacheKey(accountId: string, owner: string): string {
  return `${KEY_PREFIX}${accountId}:${owner.toLowerCase()}`;
}

/**
 * Downloads an owner's repos and stores them, sharing one request between
 * callers that ask at the same time.
 */
function refresh(account: GithubAccount, owner: string): Promise<RepoSummary[]> {
  const key = cacheKey(account.id, owner);
  let pending = inflight.get(key);
  if (!pending) {
    pending = fetchOwnerRepos(account.token, owner, account.login)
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
 * refreshing it in the background once it is older than 15 minutes, and
 * downloads them first when nothing is cached yet.
 */
export async function getRepos(account: GithubAccount, owner: string): Promise<RepoSummary[]> {
  const key = cacheKey(account.id, owner);
  const cached = (await chrome.storage.local.get(key))[key] as CacheEntry | undefined;
  if (cached) {
    if (Date.now() - cached.fetchedAt > TTL_MS) void refresh(account, owner).catch(() => {});
    return cached.repos;
  }
  return refresh(account, owner);
}

/**
 * Deletes cached repo lists, for one account or all of them, so the next
 * search downloads fresh ones.
 */
export async function clearRepoCache(accountId?: string): Promise<void> {
  const all = await chrome.storage.local.get(null);
  const prefix = accountId ? `${KEY_PREFIX}${accountId}:` : KEY_PREFIX;
  const keys = Object.keys(all).filter((k) => k.startsWith(prefix));
  if (keys.length) await chrome.storage.local.remove(keys);
}
