export type StorageAreaName = "sync" | "local" | "session";

/**
 * Reads one key from a Chrome storage area and returns its raw value, or
 * undefined when nothing is stored. Saves every caller from the
 * `(await area.get(key))[key]` dance.
 */
export async function readKey<T>(area: StorageAreaName, key: string): Promise<T | undefined> {
  return (await chrome.storage[area].get(key))[key] as T | undefined;
}

export interface SyncStore<T> {
  load(): Promise<T>;
  save(value: T): Promise<void>;
  watch(callback: (value: T) => void): () => void;
}

/**
 * Creates the load, save and watch trio for one value kept in
 * chrome.storage.sync under a key. Whatever is stored, including nothing or
 * a hand-edited value, passes through `normalize` so callers always get a
 * well-formed value. Settings and commands share this instead of each
 * repeating the storage plumbing.
 */
export function syncStore<T>(key: string, normalize: (raw: unknown) => T): SyncStore<T> {
  return {
    /**
     * Reads the stored value, normalized.
     */
    async load() {
      return normalize(await readKey<unknown>("sync", key));
    },

    /**
     * Stores the value as given.
     */
    async save(value) {
      await chrome.storage.sync.set({ [key]: value });
    },

    /**
     * Calls back with the normalized value whenever it changes anywhere,
     * and returns an unsubscribe function.
     */
    watch(callback) {
      /**
       * Forwards a change of this key, ignoring other keys and other
       * storage areas.
       */
      const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string): void => {
        if (area === "sync" && key in changes) callback(normalize(changes[key].newValue));
      };
      chrome.storage.onChanged.addListener(listener);
      return () => chrome.storage.onChanged.removeListener(listener);
    },
  };
}
