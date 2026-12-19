import { readKey } from "./storage";

export interface SourceRecent {
  id: string;
  title: string;
  subtitle: string;
  url: string;
  openedAt: number;
}

export const SOURCE_RECENTS_CAP = 50;
const KEY_PREFIX = "recentSourceOpens:";

/**
 * Names the chrome.storage.local key that holds one custom source
 * command's recents.
 */
export function sourceRecentsKey(commandId: string): string {
  return `${KEY_PREFIX}${commandId}`;
}

/**
 * Returns a new recents list with the given entry first, dropping its
 * older entry (same id) and trimming to the cap.
 */
export function pushSourceRecent(list: SourceRecent[], entry: SourceRecent, cap: number = SOURCE_RECENTS_CAP): SourceRecent[] {
  return [entry, ...list.filter((r) => r.id !== entry.id)].slice(0, cap);
}

/**
 * Reads one custom source command's recents, newest first, ignoring
 * anything stored that is not a well-formed entry.
 */
export async function loadSourceRecents(commandId: string): Promise<SourceRecent[]> {
  const list = await readKey<unknown>("local", sourceRecentsKey(commandId));
  if (!Array.isArray(list)) return [];
  return list.filter((r): r is SourceRecent => !!r && typeof r.id === "string" && typeof r.title === "string" && typeof r.openedAt === "number");
}

/**
 * Remembers that a result of a custom source command was just opened,
 * keeping its title, subtitle and address so it can be listed when the
 * source does not send it.
 */
export async function recordSourceOpen(commandId: string, entry: Omit<SourceRecent, "openedAt">): Promise<void> {
  const list = await loadSourceRecents(commandId);
  await chrome.storage.local.set({ [sourceRecentsKey(commandId)]: pushSourceRecent(list, { ...entry, openedAt: Date.now() }) });
}

/**
 * Removes every recent of one custom source command, such as when the
 * command is deleted.
 */
export async function removeSourceRecents(commandId: string): Promise<void> {
  await chrome.storage.local.remove(sourceRecentsKey(commandId));
}
