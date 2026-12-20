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
  return { settings: { ...DEFAULT_SETTINGS, width: "wide" }, commands, favorites: [{ key: "url:https://acme.test/", title: "Acme", at: 1, order: 1 }], ...extra };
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

  it("keeps the favorites' own order, and gives favorites from an older file their oldest-first order", () => {
    const favorites = [
      { key: "url:https://a.acme.test/", title: "A", at: 1, order: 9 },
      { key: "url:https://b.acme.test/", title: "B", at: 2, order: 3 },
    ];
    expect(parseBackup(backupToJson(sample({ favorites }))).favorites.map((f) => [f.title, f.order])).toEqual([
      ["B", 3],
      ["A", 9],
    ]);
    const old = JSON.stringify({ format: "konkord-commander-settings", version: 1, favorites: [{ key: "url:https://b.acme.test/", title: "B", at: 2 }, { key: "url:https://a.acme.test/", title: "A", at: 1 }] });
    expect(parseBackup(old).favorites.map((f) => [f.title, f.order])).toEqual([
      ["A", 1],
      ["B", 2],
    ]);
  });

  it("drops imported page favorites with javascript: or data: URLs, and keeps other kinds", () => {
    const favorites = [
      { key: "url:https://acme.test/", title: "Web", at: 1, order: 1 },
      { key: "url:javascript:alert(1)", title: "Script", at: 2, order: 2 },
      { key: "url: Data:text/html,x", title: "Data", at: 3, order: 3 },
      { key: "url:file:///Users/octocat/notes.txt", title: "File", at: 4, order: 4 },
      { key: "repo:acme/widgets", title: "Repo", at: 5, order: 5 },
      { key: "src:c9:1", title: "Source", at: 6, order: 6, url: "javascript:alert(1)" },
    ];
    const imported = parseBackup(backupToJson(sample({ favorites }))).favorites;
    expect(imported.map((f) => f.title)).toEqual(["Web", "File", "Repo", "Source"]);
    expect(imported.find((f) => f.title === "Source")?.url).toBeUndefined();
  });

  it("moves an older file's accent and theme to the current ones", () => {
    const old = JSON.parse(backupToJson(sample()));
    old.settings.accent = "blue";
    old.settings.theme = "graphite";
    const settings = parseBackup(JSON.stringify(old)).settings;
    expect(settings.accent).toBe("ocean");
    expect(settings.theme).toBe("dark");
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
