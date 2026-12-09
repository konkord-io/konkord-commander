import { readKey } from "../../shared/storage";

export interface RecentOpen {
  id: string;
  openedAt: number;
}

const BOOKMARK_RECENTS = "recentBookmarkOpens";
export const REPO_RECENTS = "recentRepoOpens";
const MAX_TRACKED = 50;

/**
 * Returns a new recent-opens list with the given id moved to the front,
 * dropping its older entry and trimming to the tracking cap.
 */
export function pushRecent(list: RecentOpen[], id: string, now: number, cap = MAX_TRACKED): RecentOpen[] {
  return [{ id, openedAt: now }, ...list.filter((r) => r.id !== id)].slice(0, cap);
}

/**
 * Reads one recent-opens list (bookmarks or repos), newest first.
 */
export async function loadRecent(key = BOOKMARK_RECENTS): Promise<RecentOpen[]> {
  const list = await readKey<unknown>("local", key);
  return Array.isArray(list) ? (list as RecentOpen[]) : [];
}

/**
 * Records that something (a bookmark id or a repo's full name) was just
 * opened through Konkord Commander.
 */
export async function recordOpen(id: string, key = BOOKMARK_RECENTS): Promise<void> {
  const list = await loadRecent(key);
  await chrome.storage.local.set({ [key]: pushRecent(list, id, Date.now(), key === REPO_RECENTS ? 200 : MAX_TRACKED) });
}
