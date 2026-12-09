import { describe, expect, it } from "vitest";
import { tokensAfterImport } from "../options/backup";
import { backupFileName, backupToJson, describeBackup, parseBackup, type Backup } from "./backup";
import { DEFAULT_SETTINGS } from "./settings";
import type { CommandConfig } from "./commands";

const commands: CommandConfig[] = [
  { id: "c1", prefix: "gha", label: "Acme repos", type: "github", github: { owners: ["acme"], refresh: "hour" } },
  { id: "c2", prefix: "w", label: "Work", type: "bookmarks", bookmarks: { folderIds: ["5"] } },
];
const token = { token: "ghp_x", login: "octocat", method: "token" as const };

/**
 * Builds a backup with the sample commands and one favorite.
 */
function sample(extra: Partial<Backup> = {}): Backup {
  return { settings: { ...DEFAULT_SETTINGS, width: "wide" }, commands, favorites: [{ key: "url:https://acme.test/", title: "Acme", at: 1 }], ...extra };
}

describe("settings file", () => {
  it("round-trips settings, commands and favorites, and tokens only when included", () => {
    const plain = parseBackup(backupToJson(sample()));
    expect(plain.settings.width).toBe("wide");
    expect(plain.commands.map((c) => c.prefix)).toEqual(["gha", "w"]);
    expect(plain.favorites).toHaveLength(1);
    expect(plain.tokens).toBeUndefined();
    expect(backupToJson(sample())).not.toContain("githubTokens");
    expect(parseBackup(backupToJson(sample({ tokens: { c1: { acme: token } } }))).tokens).toEqual({ c1: { acme: token } });
  });

  it("refuses files that are not settings files or come from a newer version", () => {
    expect(() => parseBackup("{")).toThrow(/not valid JSON/);
    expect(() => parseBackup(JSON.stringify({ format: "other" }))).toThrow(/not a Konkord Commander settings file/);
    expect(() => parseBackup(JSON.stringify({ format: "konkord-commander-settings", version: 99 }))).toThrow(/newer version/);
  });

  it("describes what a file holds and names it by date", () => {
    expect(describeBackup(sample())).toBe("settings, 2 commands and 1 favorite");
    expect(describeBackup(sample({ tokens: { c1: { acme: token } } }))).toBe("settings, 2 commands, 1 favorite and GitHub tokens");
    expect(backupFileName(new Date(2026, 11, 9))).toBe("konkord-commander-settings-2026-12-09.json");
  });
});

describe("tokensAfterImport", () => {
  it("keeps this computer's tokens for imported commands when the file has none", () => {
    expect(tokensAfterImport(sample(), { c1: { acme: token }, gone: { acme: token } })).toEqual({ c1: { acme: token } });
  });

  it("uses the file's tokens when it has them", () => {
    const other = { ...token, token: "ghp_file" };
    expect(tokensAfterImport(sample({ tokens: { c1: { acme: other } } }), { c1: { acme: token } })).toEqual({ c1: { acme: other } });
  });
});
