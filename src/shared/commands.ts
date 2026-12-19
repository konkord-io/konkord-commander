import { DEFAULT_PALETTE_KEYS, paletteKeyTaken, reservedReason, type PaletteKeys } from "./palette-keys";
import { commandText, DEFAULT_COMMAND_PREFIX } from "./query";
import { syncStore } from "./storage";
import { isShortcut, normalizeShortcut } from "./shortcut";

const COMMAND_TYPES = ["bookmarks", "github", "custom"] as const;
export type CommandType = (typeof COMMAND_TYPES)[number];

export interface BookmarksCommandOptions {
  folderIds: string[];
  grouped?: boolean;
}

const REFRESH_INTERVALS = ["hour", "day", "week"] as const;
export type RefreshInterval = (typeof REFRESH_INTERVALS)[number];
export const DEFAULT_REFRESH: RefreshInterval = "hour";

const REFRESH_MS: Record<RefreshInterval, number> = {
  hour: 60 * 60 * 1000,
  day: 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
};

export interface GithubCommandOptions {
  owners: string[];
  refresh: RefreshInterval;
  includeArchived?: boolean;
}

/**
 * Turns a command's "Update repo list" choice into the age, in
 * milliseconds, after which its cached repo lists are refreshed.
 */
export function refreshMs(interval: RefreshInterval | undefined): number {
  return REFRESH_MS[interval ?? DEFAULT_REFRESH];
}

export interface CustomCommandOptions {
  url: string;
}

/**
 * Checks a custom source's address: an https URL, or http only on this
 * computer (localhost) for trying out a source while building
 * it. Returns a problem to show, or null.
 */
export function sourceUrlProblem(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return "Enter the source's full address, such as https://ops.acme.test/konkord.";
  }
  const local = parsed.hostname === "localhost";
  if (parsed.protocol === "https:" || (parsed.protocol === "http:" && local)) return null;
  return "The source must use https (http is allowed only for localhost).";
}

/**
 * Gives the site-access pattern Chrome asks permission for to reach a
 * custom source, such as https://ops.acme.test/* (any port).
 */
export function sourceHostPattern(url: string): string {
  const parsed = new URL(url);
  return `${parsed.protocol}//${parsed.hostname}/*`;
}

export interface CommandConfig {
  id: string;
  prefix: string;
  label: string;
  type: CommandType;
  bookmarks?: BookmarksCommandOptions;
  github?: GithubCommandOptions;
  custom?: CustomCommandOptions;
  shortcut?: string;
}

export const BUILTIN_PREFIXES = ["tabs", "history", "about", "settings", "keys"] as const;
export type BuiltinType = (typeof BUILTIN_PREFIXES)[number];

/**
 * The provider id of each built-in command, by its type.
 */
export const BUILTIN_ID: Record<BuiltinType, string> = {
  tabs: "builtin:tabs",
  history: "builtin:history",
  about: "builtin:about",
  settings: "builtin:settings",
  keys: "builtin:keys",
};

export const BUILTIN_LABELS: Record<BuiltinType, string> = {
  tabs: "Open tabs",
  history: "Browser history",
  about: "About Konkord Commander",
  settings: "Konkord Commander settings",
  keys: "Keyboard shortcuts",
};

export interface CommandInfo {
  id: string;
  prefix: string;
  label: string;
  type: CommandType | BuiltinType;
  shortcut?: string;
  shortcutLabel?: string;
}

const STORAGE_KEY = "commands";
const PREFIX_RE = /^[a-z0-9][a-z0-9-]{0,15}$/;
const OWNER_RE = /^[a-z0-9](?:[a-z0-9-]{0,38})$/i;

/**
 * Cleans one typed GitHub org or user name: trims it and drops a leading
 * "@", so "@octocat" and "octocat" mean the same owner everywhere.
 */
export function cleanOwner(name: string): string {
  return name.trim().replace(/^@/, "");
}

/**
 * Splits free text such as "acme, acme-labs octocat" into a clean,
 * de-duplicated list of GitHub owner names.
 */
export function parseOwners(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[\s,]+/)) {
    const name = cleanOwner(raw);
    if (!name || !OWNER_RE.test(name) || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push(name);
  }
  return out;
}

/**
 * Explains why a shortcut cannot be given to a command: it is not a
 * modifier plus letter or digit, the palette or Chrome needs it (including
 * the palette keys set in Settings → Keyboard), or another command (other
 * than the one with id selfId) already has it. Returns null when it is
 * free. One copy of the wording, used by validation and by the
 * shortcut recorder in Settings.
 */
export function shortcutProblem(
  shortcut: string | null | undefined,
  selfId: string,
  others: CommandConfig[],
  symbol: string = DEFAULT_COMMAND_PREFIX,
  paletteKeys: PaletteKeys = DEFAULT_PALETTE_KEYS,
): string | null {
  if (!isShortcut(shortcut)) return "A shortcut needs ⌘, ⌃ or ⌥ plus a letter or digit.";
  const reserved = reservedReason(shortcut);
  if (reserved) return `That shortcut is taken: ${reserved}.`;
  const palette = paletteKeyTaken(shortcut, paletteKeys);
  if (palette) return `That shortcut is the palette's ${palette} key (Settings → Keyboard).`;
  const clash = others.find((o) => o.id !== selfId && o.shortcut === shortcut);
  if (clash) return `That shortcut is already used by ${commandText(symbol, clash.prefix)}.`;
  return null;
}

/**
 * Checks one command against the rules and the other commands, returning a
 * message describing the first problem, or null when it is valid. Commands
 * are named with the given symbol, the one chosen in Settings, and a
 * shortcut may not take one of the palette keys.
 */
export function validateCommand(
  cmd: CommandConfig,
  others: CommandConfig[],
  symbol: string = DEFAULT_COMMAND_PREFIX,
  paletteKeys: PaletteKeys = DEFAULT_PALETTE_KEYS,
): string | null {
  if (!PREFIX_RE.test(cmd.prefix)) {
    return "The keyword must be 1–16 lowercase letters, digits or dashes, starting with a letter or digit.";
  }
  if ((BUILTIN_PREFIXES as readonly string[]).includes(cmd.prefix)) {
    return `${commandText(symbol, cmd.prefix)} is built into Konkord Commander.`;
  }
  if (others.some((o) => o.id !== cmd.id && o.prefix === cmd.prefix)) {
    return `${commandText(symbol, cmd.prefix)} is already used by another command.`;
  }
  if (!cmd.label.trim()) return "Give the command a name.";
  if (cmd.shortcut) {
    const problem = shortcutProblem(cmd.shortcut, cmd.id, others, symbol, paletteKeys);
    if (problem) return problem;
  }
  if (cmd.type === "github" && !cmd.github?.owners.length) return "Add at least one GitHub org or user.";
  if (cmd.type === "bookmarks" && !cmd.bookmarks?.folderIds.length) {
    return "Choose at least one bookmark folder.";
  }
  if (cmd.type === "custom") return sourceUrlProblem(cmd.custom?.url ?? "");
  return null;
}

/**
 * Turns whatever is stored into a list of well-formed commands, dropping
 * entries that are broken or whose prefix repeats an earlier one. A saved
 * shortcut that is no longer allowed (now reserved, or taken by an earlier
 * command) is dropped on its own, so the command itself is kept.
 */
export function normalizeCommands(raw: unknown): CommandConfig[] {
  if (!Array.isArray(raw)) return [];
  const out: CommandConfig[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    if (!r || typeof r !== "object") continue;
    const type = COMMAND_TYPES.includes(r.type as CommandType) ? (r.type as CommandType) : null;
    if (!type || typeof r.id !== "string" || typeof r.prefix !== "string") continue;
    const cmd: CommandConfig = {
      id: r.id,
      prefix: r.prefix,
      label: typeof r.label === "string" ? r.label : r.prefix,
      type,
    };
    if (type === "github") {
      const g = (r.github ?? {}) as Record<string, unknown>;
      cmd.github = {
        owners: Array.isArray(g.owners) ? parseOwners(g.owners.join(" ")) : [],
        refresh: REFRESH_INTERVALS.includes(g.refresh as RefreshInterval) ? (g.refresh as RefreshInterval) : DEFAULT_REFRESH,
        includeArchived: g.includeArchived === true,
      };
    } else if (type === "custom") {
      const c = (r.custom ?? {}) as Record<string, unknown>;
      cmd.custom = { url: typeof c.url === "string" ? c.url.trim() : "" };
    } else {
      const b = (r.bookmarks ?? {}) as Record<string, unknown>;
      cmd.bookmarks = {
        folderIds: Array.isArray(b.folderIds) ? b.folderIds.filter((f): f is string => typeof f === "string") : [],
        grouped: b.grouped === true,
      };
    }
    if (validateCommand(cmd, out) !== null) continue;
    if (isShortcut(r.shortcut)) {
      const withShortcut = { ...cmd, shortcut: normalizeShortcut(r.shortcut) };
      if (validateCommand(withShortcut, out) === null) cmd.shortcut = withShortcut.shortcut;
    }
    out.push(cmd);
  }
  return out;
}

/**
 * Creates a random id for a new command, so renaming its prefix later keeps
 * its token and cached repos attached.
 */
export function newCommandId(): string {
  return `cmd-${crypto.randomUUID()}`;
}

const commandStore = syncStore<CommandConfig[]>(STORAGE_KEY, normalizeCommands);

/**
 * Reads the custom commands synced with the Chrome profile.
 */
export async function loadCommands(): Promise<CommandConfig[]> {
  return commandStore.load();
}

/**
 * Saves the full list of custom commands.
 */
export async function saveCommands(commands: CommandConfig[]): Promise<void> {
  await commandStore.save(commands);
}

/**
 * Calls back with the new command list whenever it changes, and returns an
 * unsubscribe function.
 */
export function watchCommands(callback: (commands: CommandConfig[]) => void): () => void {
  return commandStore.watch(callback);
}
