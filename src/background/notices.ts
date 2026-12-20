import type { Notice } from "../shared/types";
import { readKey } from "../shared/storage";

const PENDING_KEY = "notice";
const LEGACY_UPDATED_KEY = "updatedTo";
const DISMISSED_KEY = "dismissedNotices";
const MAX_DISMISSED = 20;
const MAX_ID_LENGTH = 64;

/**
 * Picks the notice an install event calls for: a welcome for a fresh
 * install, "Updated to" for an update to a new version, and nothing for a
 * reload of the same version (as during development) or Chrome's own
 * updates.
 */
export function noticeForInstall(reason: string, previousVersion: string | undefined, version: string): Notice | null {
  if (reason === "install") return { id: "welcome", kind: "welcome" };
  if (reason === "update" && previousVersion && previousVersion !== version) return { id: `update:${version}`, kind: "update", version };
  return null;
}

/**
 * Keeps the notice an install event calls for on this computer, replacing
 * one that was never dismissed, and drops the update marker older versions
 * of the extension left behind.
 */
export async function rememberInstall(reason: string, previousVersion: string | undefined, version: string): Promise<void> {
  const notice = noticeForInstall(reason, previousVersion, version);
  await chrome.storage.local.remove(LEGACY_UPDATED_KEY);
  if (notice) await chrome.storage.local.set({ [PENDING_KEY]: notice });
}

/**
 * Listens for Chrome installing or updating the extension, so the next
 * palette can show the welcome or the update notice.
 */
export function watchNotices(): void {
  chrome.runtime.onInstalled.addListener(({ reason, previousVersion }) => {
    void rememberInstall(reason, previousVersion, chrome.runtime.getManifest().version);
  });
}

/**
 * Accepts a stored notice only when it has the shape the palette expects,
 * so a broken or hand-edited value shows nothing.
 */
function asNotice(raw: unknown): Notice | null {
  if (!raw || typeof raw !== "object") return null;
  const { id, kind, version } = raw as Record<string, unknown>;
  if (typeof id !== "string") return null;
  if (kind === "welcome") return { id, kind };
  if (kind === "update" && typeof version === "string") return { id, kind, version };
  return null;
}

/**
 * Reads the ids of the notices dismissed on any of the user's computers,
 * kept in sync storage.
 */
async function dismissedIds(): Promise<string[]> {
  const raw = await readKey<unknown>("sync", DISMISSED_KEY);
  return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === "string") : [];
}

/**
 * Returns the notice waiting on this computer, every time the palette asks,
 * until it is dismissed here or on another computer; a notice dismissed
 * elsewhere is forgotten here too.
 */
export async function currentNotice(): Promise<Notice | null> {
  const notice = asNotice(await readKey<unknown>("local", PENDING_KEY));
  if (!notice) return null;
  if ((await dismissedIds()).includes(notice.id)) {
    await chrome.storage.local.remove(PENDING_KEY);
    return null;
  }
  return notice;
}

/**
 * Retires a notice for good: adds its id to the dismissed list in sync
 * storage (the newest MAX_DISMISSED, without repeats), so no computer
 * shows it again, and forgets it here when it is the one waiting.
 */
export async function dismissNotice(id: string): Promise<void> {
  if (typeof id !== "string" || id.length === 0 || id.length > MAX_ID_LENGTH) return;
  const ids = [...(await dismissedIds()).filter((d) => d !== id), id].slice(-MAX_DISMISSED);
  await chrome.storage.sync.set({ [DISMISSED_KEY]: ids });
  const waiting = asNotice(await readKey<unknown>("local", PENDING_KEY));
  if (waiting?.id === id) await chrome.storage.local.remove(PENDING_KEY);
}
