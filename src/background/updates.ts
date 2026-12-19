const UPDATED_KEY = "updatedTo";

/**
 * Remembers that Chrome updated the extension to a new version, so the
 * next palette can say so once. Reloading the same version (as during
 * development) is not an update.
 */
export function watchUpdates(): void {
  chrome.runtime.onInstalled.addListener(({ reason, previousVersion }) => {
    const version = chrome.runtime.getManifest().version;
    if (reason === "update" && previousVersion && previousVersion !== version) {
      void chrome.storage.local.set({ [UPDATED_KEY]: version });
    }
  });
}

/**
 * Hands out the version the extension was updated to, once: returns it and
 * forgets it, or returns null when there is no update to tell about.
 */
export async function takeUpdateNotice(): Promise<string | null> {
  const stored = await chrome.storage.local.get(UPDATED_KEY);
  const version = stored[UPDATED_KEY];
  if (typeof version !== "string") return null;
  await chrome.storage.local.remove(UPDATED_KEY);
  return version;
}
