import { MAX_HISTORY_EXCLUDES, MAX_EXCLUDE_LENGTH } from "./history-filters";
import { HISTORY_SORTS, type HistorySort } from "./history-rank";
import { AUTOSTACK_DEFAULT_MIN, HISTORY_STACK_MODES, normalizeAutostackMin, normalizeAutostackSkip, normalizeStackRules, type HistoryStackMode, type StackRule } from "./history-stacks";
import { DEFAULT_PALETTE_KEYS, normalizePaletteKeys, type PaletteKeys } from "./palette-keys";
import { COMMAND_PREFIXES, DEFAULT_COMMAND_PREFIX, type CommandPrefix } from "./query";
import { syncStore } from "./storage";
import { OPEN_MODES, type OpenMode } from "./types";

const THEMES = ["system", "light", "dark"] as const;
const ACCENTS = ["graphite", "konkord", "ocean", "forest", "dusk", "wine", "nordic"] as const;
const DENSITIES = ["comfortable", "compact"] as const;
const WIDTHS = ["small", "normal", "wide"] as const;
const HEADER_ALIGNS = ["left", "center"] as const;
export const SHOWN_COUNTS = ["off", "3", "5", "10", "all"] as const;

export type Theme = (typeof THEMES)[number];
export type Accent = (typeof ACCENTS)[number];
export type Density = (typeof DENSITIES)[number];
export type HeaderAlign = (typeof HEADER_ALIGNS)[number];
export type PaletteWidth = (typeof WIDTHS)[number];
export type ShownCount = (typeof SHOWN_COUNTS)[number];

/**
 * Turns a Favorites or Recents setting into how many rows show before you
 * type: none for Off, every one for All, otherwise the number chosen.
 */
export function shownLimit(count: ShownCount): number {
  if (count === "off") return 0;
  if (count === "all") return Infinity;
  return Number(count);
}

export const PALETTE_WIDTH_PX: Record<PaletteWidth, number> = { small: 640, normal: 760, wide: 940 };

export interface Settings {
  theme: Theme;
  accent: Accent;
  density: Density;
  headerAlign: HeaderAlign;
  width: PaletteWidth;
  showUrl: boolean;
  showFolder: boolean;
  openMode: OpenMode;
  blurPage: boolean;
  dimPage: number;
  glow: number;
  transparency: number;
  historyExcludes: string[];
  historySort: HistorySort;
  historyStacks: StackRule[];
  historyStackMode: HistoryStackMode;
  historyAutostack: boolean;
  historyAutostackMin: number;
  historyAutostackSkip: string[];
  commandPrefix: CommandPrefix;
  paletteKeys: PaletteKeys;
  favoritesShown: ShownCount;
  recentsShown: ShownCount;
  recentTabs: boolean;
}

export const APPEARANCE_KEYS = ["theme", "accent", "density", "headerAlign", "width", "blurPage", "dimPage", "glow", "transparency"] as const;

/**
 * Picks the default value of every Appearance setting, for the Reset to
 * defaults button; Results settings are left out.
 */
export function appearanceDefaults(): Partial<Settings> {
  return Object.fromEntries(APPEARANCE_KEYS.map((k) => [k, DEFAULT_SETTINGS[k]])) as Partial<Settings>;
}

const ROW_LAYOUTS: { showUrl: boolean; showFolder: boolean; label: string }[] = [
  { showUrl: false, showFolder: false, label: "Title only" },
  { showUrl: true, showFolder: false, label: "Title and description" },
  { showUrl: true, showFolder: true, label: "Title, description and info" },
  { showUrl: false, showFolder: true, label: "Title and info" },
];

/**
 * Steps Show details and Show info to the next of the four row layouts, in
 * the order the row style shortcut cycles them, and names the new layout.
 * shown says whether the list on screen has any description lines and any
 * info on the right; layouts that would look the same there as now are
 * skipped, so inside a bookmark folder (no info) each press visibly
 * toggles the description line. When no layout would look different, it
 * simply steps to the next one.
 */
export function nextRowLayout(
  settings: Pick<Settings, "showUrl" | "showFolder">,
  shown: { details: boolean; info: boolean } = { details: true, info: true },
): {
  change: Pick<Settings, "showUrl" | "showFolder">;
  label: string;
} {
  const at = ROW_LAYOUTS.findIndex((l) => l.showUrl === settings.showUrl && l.showFolder === settings.showFolder);
  /**
   * Describes what a layout shows in this list, to compare layouts by.
   */
  const look = (l: { showUrl: boolean; showFolder: boolean }): string => `${l.showUrl && shown.details}/${l.showFolder && shown.info}`;
  const now = look(settings);
  const order = [1, 2, 3].map((step) => ROW_LAYOUTS[(at + step) % ROW_LAYOUTS.length]);
  const next = order.find((l) => look(l) !== now) ?? order[0];
  return { change: { showUrl: next.showUrl, showFolder: next.showFolder }, label: next.label };
}

export const DIM_MAX = 90;
export const GLOW_MAX = 100;
export const TRANSPARENCY_MAX = 60;

export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  accent: "graphite",
  density: "comfortable",
  headerAlign: "left",
  width: "normal",
  showUrl: false,
  showFolder: true,
  openMode: "newTab",
  blurPage: true,
  dimPage: 70,
  glow: 30,
  transparency: 15,
  historyExcludes: [],
  historySort: "frecency",
  historyStacks: [],
  historyStackMode: "always",
  historyAutostack: true,
  historyAutostackMin: AUTOSTACK_DEFAULT_MIN,
  historyAutostackSkip: [],
  commandPrefix: DEFAULT_COMMAND_PREFIX,
  paletteKeys: DEFAULT_PALETTE_KEYS,
  favoritesShown: "5",
  recentsShown: "5",
  recentTabs: true,
};

/**
 * Keeps a slider setting a whole percentage from 0 to max, falling back to
 * the given default for anything that is not a number.
 */
function percent(value: unknown, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(0, Math.round(value)));
}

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
export function resolveOpenMode(base: OpenMode, mods: OpenModifiers): OpenMode {
  if (mods.shift) return base === "newWindow" ? "current" : "newWindow";
  if (mods.primary) return base === "newTab" ? "current" : "newTab";
  return base;
}

export const OPEN_MODE_LABELS: Record<OpenMode, string> = {
  current: "Same tab",
  newTab: "New tab",
  newWindow: "New window",
};

const STORAGE_KEY = "settings";

/**
 * Keeps the /history exclude filters a short list of non-empty strings,
 * dropping anything else a stale or hand-edited value might hold.
 */
function excludeList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim().slice(0, MAX_EXCLUDE_LENGTH))
    .filter(Boolean)
    .slice(0, MAX_HISTORY_EXCLUDES);
}

/**
 * Returns the value if it is one of the allowed options, otherwise the
 * fallback, so a stale or hand-edited stored value can never break the UI.
 */
function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

const OLD_ACCENTS: Record<string, Accent> = {
  blue: "ocean",
  purple: "dusk",
  pink: "dusk",
  orange: "wine",
  green: "forest",
};

const OLD_THEMES: Record<string, Theme> = {
  graphite: "dark",
};

/**
 * Reads a stored accent, moving a single colour saved before accents became
 * colour pairs to the pair closest to it, so nobody loses their choice;
 * anything unknown or missing becomes the default, Graphite.
 */
function normalizeAccent(value: unknown): Accent {
  const moved = typeof value === "string" && Object.hasOwn(OLD_ACCENTS, value) ? OLD_ACCENTS[value] : value;
  return oneOf(moved, ACCENTS, DEFAULT_SETTINGS.accent);
}

/**
 * Reads a stored theme, turning the short-lived Graphite theme into Dark
 * (Graphite is an accent now), and anything unknown into the default.
 */
function normalizeTheme(value: unknown): Theme {
  const moved = typeof value === "string" && Object.hasOwn(OLD_THEMES, value) ? OLD_THEMES[value] : value;
  return oneOf(moved, THEMES, DEFAULT_SETTINGS.theme);
}

/**
 * Turns whatever is stored into a complete, valid Settings object, filling
 * missing or invalid fields from the defaults.
 */
export function normalizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    theme: normalizeTheme(r.theme),
    accent: normalizeAccent(r.accent),
    density: oneOf(r.density, DENSITIES, DEFAULT_SETTINGS.density),
    headerAlign: oneOf(r.headerAlign, HEADER_ALIGNS, DEFAULT_SETTINGS.headerAlign),
    width: oneOf(r.width, WIDTHS, DEFAULT_SETTINGS.width),
    showUrl: typeof r.showUrl === "boolean" ? r.showUrl : DEFAULT_SETTINGS.showUrl,
    showFolder: typeof r.showFolder === "boolean" ? r.showFolder : DEFAULT_SETTINGS.showFolder,
    openMode: oneOf(r.openMode, OPEN_MODES, DEFAULT_SETTINGS.openMode),
    blurPage: typeof r.blurPage === "boolean" ? r.blurPage : DEFAULT_SETTINGS.blurPage,
    dimPage: percent(r.dimPage, DIM_MAX, DEFAULT_SETTINGS.dimPage),
    glow: percent(r.glow, GLOW_MAX, DEFAULT_SETTINGS.glow),
    transparency: percent(r.transparency, TRANSPARENCY_MAX, DEFAULT_SETTINGS.transparency),
    historyExcludes: excludeList(r.historyExcludes),
    historySort: oneOf(r.historySort, HISTORY_SORTS, DEFAULT_SETTINGS.historySort),
    historyStacks: normalizeStackRules(r.historyStacks),
    historyStackMode: oneOf(r.historyStackMode, HISTORY_STACK_MODES, DEFAULT_SETTINGS.historyStackMode),
    historyAutostack: typeof r.historyAutostack === "boolean" ? r.historyAutostack : DEFAULT_SETTINGS.historyAutostack,
    historyAutostackMin: normalizeAutostackMin(r.historyAutostackMin),
    historyAutostackSkip: normalizeAutostackSkip(r.historyAutostackSkip),
    commandPrefix: oneOf(r.commandPrefix, COMMAND_PREFIXES, DEFAULT_SETTINGS.commandPrefix),
    paletteKeys: normalizePaletteKeys(r.paletteKeys),
    favoritesShown: oneOf(r.favoritesShown, SHOWN_COUNTS, DEFAULT_SETTINGS.favoritesShown),
    recentsShown: oneOf(r.recentsShown, SHOWN_COUNTS, DEFAULT_SETTINGS.recentsShown),
    recentTabs: typeof r.recentTabs === "boolean" ? r.recentTabs : DEFAULT_SETTINGS.recentTabs,
  };
}

const settingsStore = syncStore<Settings>(STORAGE_KEY, normalizeSettings);

/**
 * Reads the settings synced with the Chrome profile.
 */
export async function loadSettings(): Promise<Settings> {
  return settingsStore.load();
}

/**
 * Merges a change into the stored settings and saves the result, returning
 * the new settings.
 */
export async function saveSettings(change: Partial<Settings>): Promise<Settings> {
  const next = normalizeSettings({ ...(await loadSettings()), ...change });
  await settingsStore.save(next);
  return next;
}

/**
 * Calls back with the new settings whenever they change anywhere, such as on
 * the options page or on another computer, and returns an unsubscribe
 * function.
 */
export function watchSettings(callback: (settings: Settings) => void): () => void {
  return settingsStore.watch(callback);
}

/**
 * Writes the settings onto a palette root element as data attributes, which
 * the stylesheet uses to pick theme, accent, density, header alignment,
 * width and visible fields.
 */
export function applySettingsTo(el: HTMLElement, settings: Settings): void {
  el.dataset.theme = settings.theme;
  el.dataset.accent = settings.accent;
  el.dataset.density = settings.density;
  el.dataset.headerAlign = settings.headerAlign;
  el.dataset.width = settings.width;
  el.dataset.showUrl = String(settings.showUrl);
  el.dataset.showFolder = String(settings.showFolder);
  el.dataset.blurPage = String(settings.blurPage);
  el.style.setProperty("--bp-dim", String(settings.dimPage / 100));
  el.style.setProperty("--bp-glow", String(settings.glow / 100));
  el.style.setProperty("--bp-panel-alpha", String(1 - settings.transparency / 100));
}
