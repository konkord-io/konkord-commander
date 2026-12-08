export interface RecentOpen {
  id: string;
  openedAt: number;
}

const STORAGE_KEY = "recentBookmarkOpens";
const MAX_TRACKED = 50;

/**
 * Returns a new recent-opens list with the given bookmark moved to the
 * front, dropping its older entry and trimming to the tracking cap.
 */
export function pushRecent(list: RecentOpen[], id: string, now: number, cap = MAX_TRACKED): RecentOpen[] {
  return [{ id, openedAt: now }, ...list.filter((r) => r.id !== id)].slice(0, cap);
}

/**
 * Reads the bookmarks opened through Konkord Commander, newest first.
 */
export async function loadRecent(): Promise<RecentOpen[]> {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const list = stored[STORAGE_KEY];
  return Array.isArray(list) ? (list as RecentOpen[]) : [];
}

/**
 * Records that a bookmark was just opened through Konkord Commander.
 */
export async function recordOpen(id: string): Promise<void> {
  const list = await loadRecent();
  await chrome.storage.local.set({ [STORAGE_KEY]: pushRecent(list, id, Date.now()) });
}
