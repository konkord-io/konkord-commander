import { describe, expect, it } from "vitest";
import { normalizeCommands, parseOwners, refreshMs, validateCommand, type CommandConfig } from "./commands";

/**
 * Builds a valid GitHub command with the given id and prefix.
 */
function gh(id: string, prefix: string, owners = ["acme"]): CommandConfig {
  return { id, prefix, label: prefix, type: "github", github: { owners, refresh: "hour" } };
}

describe("parseOwners", () => {
  it("splits on commas and spaces, strips @ and drops duplicates", () => {
    expect(parseOwners("acme, @acme-labs  octocat ACME")).toEqual(["acme", "acme-labs", "octocat"]);
  });

  it("drops names GitHub would not allow", () => {
    expect(parseOwners("ok bad/name -dash")).toEqual(["ok"]);
  });
});

describe("validateCommand", () => {
  it("refuses the built-in prefixes", () => {
    const cmd: CommandConfig = { id: "c1", prefix: "tabs", label: "Mine", type: "bookmarks", bookmarks: { folderIds: ["1"] } };
    expect(validateCommand(cmd, [])).toMatch(/built into/);
    expect(validateCommand({ ...cmd, prefix: "history" }, [])).toMatch(/built into/);
    expect(validateCommand({ ...cmd, prefix: "about" }, [])).toMatch(/built into/);
  });

  it("accepts a well-formed command", () => {
    expect(validateCommand(gh("1", "gha"), [])).toBeNull();
  });

  it("rejects bad prefixes and duplicates", () => {
    expect(validateCommand(gh("1", "Gh A"), [])).toMatch(/keyword/);
    expect(validateCommand(gh("2", "gha"), [gh("1", "gha")])).toMatch(/already used/);
  });

  it("requires owners for GitHub, folders for bookmarks", () => {
    expect(validateCommand(gh("1", "gha", []), [])).toMatch(/org/);
    expect(validateCommand({ id: "b", prefix: "w", label: "Work", type: "bookmarks", bookmarks: { folderIds: [] } }, [])).toMatch(/folder/);
  });
});

describe("normalizeCommands", () => {
  it("defaults the repo list update to hourly and keeps a valid choice", () => {
    const raw = [
      { id: "a", prefix: "gha", label: "A", type: "github", github: { owners: ["acme"] } },
      { id: "b", prefix: "ghb", label: "B", type: "github", github: { owners: ["acme"], refresh: "week" } },
      { id: "c", prefix: "ghc", label: "C", type: "github", github: { owners: ["acme"], refresh: "minute" } },
    ];
    expect(normalizeCommands(raw).map((c) => c.github?.refresh)).toEqual(["hour", "week", "hour"]);
  });

  it("leaves archived repos out unless the command includes them", () => {
    const raw = [
      { id: "a", prefix: "gha", label: "A", type: "github", github: { owners: ["acme"] } },
      { id: "b", prefix: "ghb", label: "B", type: "github", github: { owners: ["acme"], includeArchived: true } },
    ];
    expect(normalizeCommands(raw).map((c) => c.github?.includeArchived)).toEqual([false, true]);
  });

  it("turns the choice into a refresh age", () => {
    expect(refreshMs("hour")).toBe(3_600_000);
    expect(refreshMs("day")).toBe(86_400_000);
    expect(refreshMs("week")).toBe(604_800_000);
    expect(refreshMs(undefined)).toBe(3_600_000);
  });

  it("keeps valid commands and drops broken ones and repeated prefixes", () => {
    const raw = [gh("1", "gha"), { id: "x", prefix: "nope", type: "mystery" }, gh("2", "gha"), gh("3", "ghk", ["konkord-io"])];
    expect(normalizeCommands(raw).map((c) => c.id)).toEqual(["1", "3"]);
  });

  it("returns an empty list for nothing stored", () => {
    expect(normalizeCommands(undefined)).toEqual([]);
  });

  it("keeps a command whose saved shortcut is now reserved, without the shortcut", () => {
    const [cmd] = normalizeCommands([{ ...gh("1", "ghl"), shortcut: "Shift+Meta+E" }]);
    expect(cmd.prefix).toBe("ghl");
    expect(cmd.shortcut).toBeUndefined();
  });

  it("refuses a shortcut that is one of the palette keys, as set in Settings → Keyboard", () => {
    expect(validateCommand({ ...gh("1", "gha"), shortcut: "Meta+B" }, [])).toMatch(/palette's Gear menu key/);
    expect(validateCommand({ ...gh("1", "gha"), shortcut: "Meta+J" }, [], "/", { menu: "Mod+J", keys: "Mod+I", rows: "Mod+U", actions: "Mod+K", favorite: "Mod+Shift+S" })).toMatch(/Gear menu/);
    expect(validateCommand({ ...gh("1", "gha"), shortcut: "Meta+B" }, [], "/", { menu: "Mod+J", keys: "Mod+I", rows: "Mod+U", actions: "Mod+K", favorite: "Mod+Shift+S" })).toBeNull();
  });

  it("frees ⌘K for a command once Actions has another key", () => {
    const keys = { menu: "Mod+B", keys: "Mod+I", rows: "Mod+U", actions: "Mod+J", favorite: "Mod+Shift+S" };
    expect(validateCommand({ ...gh("1", "gha"), shortcut: "Meta+K" }, [], "/", keys)).toBeNull();
    expect(validateCommand({ ...gh("1", "gha"), shortcut: "Meta+J" }, [], "/", keys)).toMatch(/Actions key/);
    expect(validateCommand({ ...gh("1", "gha"), shortcut: "Meta+T" }, [], "/", keys)).toMatch(/taken: Chrome opens a new tab/);
  });

  it("keeps both commands when they share a shortcut, giving it to the first", () => {
    const cmds = normalizeCommands([{ ...gh("1", "gha"), shortcut: "Meta+1" }, { ...gh("2", "ghl"), shortcut: "Meta+1" }]);
    expect(cmds.map((c) => [c.prefix, c.shortcut])).toEqual([
      ["gha", "Meta+1"],
      ["ghl", undefined],
    ]);
  });
});
