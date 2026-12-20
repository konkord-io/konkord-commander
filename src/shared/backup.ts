import { quantity } from "./text";
import { normalizeCommands, type CommandConfig } from "./commands";
import { canImportFavorite, normalizeFavorites, type Favorite } from "./favorites";
import { normalizeSettings, type Settings } from "./settings";
import type { OwnerTokens } from "./tokens";

export const BACKUP_FORMAT = "konkord-commander-settings";
export const BACKUP_VERSION = 1;

export interface Backup {
  settings: Settings;
  commands: CommandConfig[];
  favorites: Favorite[];
  tokens?: Record<string, OwnerTokens>;
}

/**
 * Builds the JSON text of a settings file: settings, commands and
 * favorites, plus the GitHub tokens only when they are given.
 */
export function backupToJson(backup: Backup, now: Date = new Date()): string {
  const file: Record<string, unknown> = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    settings: backup.settings,
    commands: backup.commands,
    favorites: backup.favorites,
  };
  if (backup.tokens) file.githubTokens = backup.tokens;
  return `${JSON.stringify(file, null, 2)}\n`;
}

/**
 * Names the downloaded file after the day it was made, such as
 * konkord-commander-settings-2026-12-09.json.
 */
export function backupFileName(now: Date = new Date()): string {
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  return `${BACKUP_FORMAT}-${day}.json`;
}

/**
 * Keeps only well-formed tokens from a file: per command id, per owner, a
 * token string with its login and how it was added.
 */
function cleanTokens(raw: unknown): Record<string, OwnerTokens> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Record<string, OwnerTokens> = {};
  for (const [commandId, owners] of Object.entries(raw)) {
    if (!owners || typeof owners !== "object") continue;
    const kept: OwnerTokens = {};
    for (const [owner, t] of Object.entries(owners as Record<string, unknown>)) {
      const { token, login, method } = (t ?? {}) as Record<string, unknown>;
      if (typeof token !== "string" || !token) continue;
      kept[owner.toLowerCase()] = { token, login: typeof login === "string" ? login : "", method: method === "oauth" ? "oauth" : "token" };
    }
    if (Object.keys(kept).length) out[commandId] = kept;
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * Reads a settings file, checking that it is one, and cleans every part the
 * same way stored values are cleaned, so a hand-edited file cannot store
 * anything malformed. Page favorites with javascript: or data: URLs are
 * dropped (see canImportFavorite). Throws a message to show when it cannot be used.
 */
export function parseBackup(text: string): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("This file is not valid JSON.");
  }
  const file = (raw ?? {}) as Record<string, unknown>;
  if (file.format !== BACKUP_FORMAT) throw new Error("This is not a Konkord Commander settings file.");
  if (typeof file.version !== "number" || file.version > BACKUP_VERSION) {
    throw new Error("This settings file is from a newer version of Konkord Commander. Update the extension first.");
  }
  const tokens = cleanTokens(file.githubTokens);
  return {
    settings: normalizeSettings(file.settings),
    commands: normalizeCommands(file.commands),
    favorites: normalizeFavorites(file.favorites).filter(canImportFavorite),
    ...(tokens ? { tokens } : {}),
  };
}

/**
 * Says in a few words what a settings file holds, for the import
 * confirmation, such as "settings, 5 commands, 12 favorites and GitHub
 * tokens".
 */
export function describeBackup(backup: Backup): string {
  /**
   * Counts a thing with the right singular or plural word.
   */
  const parts = ["settings", quantity(backup.commands.length, "command"), quantity(backup.favorites.length, "favorite")];
  if (backup.tokens) parts.push("GitHub tokens");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}
