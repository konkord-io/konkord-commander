import { quantity } from "./text";
import { normalizeCommands, type CommandConfig } from "./commands";
import { canImportFavorite, normalizeFavorites, type Favorite } from "./favorites";
import { normalizeSettings, type Settings } from "./settings";

export const BACKUP_FORMAT = "konkord-commander-settings";
export const BACKUP_VERSION = 1;

export interface Backup {
  settings: Settings;
  commands: CommandConfig[];
  favorites: Favorite[];
}

/**
 * Builds the JSON text of a settings file: settings, commands and
 * favorites. Tokens are never written to a file.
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
 * Reads a settings file, checking that it is one, and cleans every part the
 * same way stored values are cleaned, so a hand-edited file cannot store
 * anything malformed. Page favorites with javascript: or data: URLs are
 * dropped (see canImportFavorite). Tokens in files from older versions are
 * ignored, so tokens never come from a file. Throws a message to show when
 * it cannot be used.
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
  return {
    settings: normalizeSettings(file.settings),
    commands: normalizeCommands(file.commands),
    favorites: normalizeFavorites(file.favorites).filter(canImportFavorite),
  };
}

/**
 * Says in a few words what a settings file holds, for the import
 * confirmation, such as "settings, 5 commands and 12 favorites".
 */
export function describeBackup(backup: Backup): string {
  /**
   * Counts a thing with the right singular or plural word.
   */
  const parts = ["settings", quantity(backup.commands.length, "command"), quantity(backup.favorites.length, "favorite")];
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}
