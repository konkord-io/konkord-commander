export const THEMES = ["system", "light", "dark"] as const;
export const ACCENTS = ["blue", "purple", "pink", "orange", "green", "graphite"] as const;
export const DENSITIES = ["comfortable", "compact"] as const;
export const OPEN_MODES = ["current", "newTab", "newWindow"] as const;

export type Theme = (typeof THEMES)[number];
export type Accent = (typeof ACCENTS)[number];
export type Density = (typeof DENSITIES)[number];
export type EnterMode = (typeof OPEN_MODES)[number];

export interface Settings {
  theme: Theme;
  accent: Accent;
  density: Density;
  showUrl: boolean;
  showFolder: boolean;
  openMode: EnterMode;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  accent: "blue",
  density: "comfortable",
  showUrl: true,
  showFolder: false,
  openMode: "newTab",
};

export interface OpenModifiers {
  primary: boolean;
  shift: boolean;
}

/**
 * Works out where a result opens from the "Open with ↵" setting and the
 * modifier keys: plain ↵ uses the setting, ⌘↵ (Ctrl+↵) swaps between the
 * same tab and a new tab, and ⇧↵ opens a new window, or the same tab when
 * ↵ already opens a new window, so every target stays one key away.
 */
export function resolveOpenMode(base: EnterMode, mods: OpenModifiers): EnterMode {
  if (mods.shift) return base === "newWindow" ? "current" : "newWindow";
  if (mods.primary) return base === "newTab" ? "current" : "newTab";
  return base;
}

export const OPEN_MODE_LABELS: Record<EnterMode, string> = {
  current: "Same tab",
  newTab: "New tab",
  newWindow: "New window",
};

const STORAGE_KEY = "settings";

/**
 * Returns the value if it is one of the allowed options, otherwise the
 * fallback, so a stale or hand-edited stored value can never break the UI.
 */
function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/**
 * Turns whatever is stored into a complete, valid Settings object, filling
 * missing or invalid fields from the defaults.
 */
export function normalizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    theme: oneOf(r.theme, THEMES, DEFAULT_SETTINGS.theme),
    accent: oneOf(r.accent, ACCENTS, DEFAULT_SETTINGS.accent),
    density: oneOf(r.density, DENSITIES, DEFAULT_SETTINGS.density),
    showUrl: typeof r.showUrl === "boolean" ? r.showUrl : DEFAULT_SETTINGS.showUrl,
    showFolder: typeof r.showFolder === "boolean" ? r.showFolder : DEFAULT_SETTINGS.showFolder,
    openMode: oneOf(r.openMode, OPEN_MODES, DEFAULT_SETTINGS.openMode),
  };
}

/**
 * Reads the settings synced with the Chrome profile.
 */
export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.sync.get(STORAGE_KEY);
  return normalizeSettings(stored[STORAGE_KEY]);
}

/**
 * Merges a change into the stored settings and saves the result, returning
 * the new settings.
 */
export async function saveSettings(change: Partial<Settings>): Promise<Settings> {
  const next = normalizeSettings({ ...(await loadSettings()), ...change });
  await chrome.storage.sync.set({ [STORAGE_KEY]: next });
  return next;
}

/**
 * Calls back with the new settings whenever they change anywhere, such as on
 * the options page or on another computer, and returns an unsubscribe
 * function.
 */
export function watchSettings(callback: (settings: Settings) => void): () => void {
  /**
   * Forwards a change of the stored settings, ignoring other keys and other
   * storage areas.
   */
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string): void => {
    if (area === "sync" && STORAGE_KEY in changes) callback(normalizeSettings(changes[STORAGE_KEY].newValue));
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}

/**
 * Writes the settings onto a palette root element as data attributes, which
 * the stylesheet uses to pick theme, accent, density and visible fields.
 */
export function applySettingsTo(el: HTMLElement, settings: Settings): void {
  el.dataset.theme = settings.theme;
  el.dataset.accent = settings.accent;
  el.dataset.density = settings.density;
  el.dataset.showUrl = String(settings.showUrl);
  el.dataset.showFolder = String(settings.showFolder);
}
