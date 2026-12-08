import { describe, expect, it } from "vitest";
import { normalizeCommands, parseOwners, validateCommand, type CommandConfig } from "./commands";

/**
 * Builds a valid GitHub command with the given id and prefix.
 */
function gh(id: string, prefix: string, owners = ["amedia"]): CommandConfig {
  return { id, prefix, label: prefix, type: "github", github: { accountId: "work", owners } };
}

describe("parseOwners", () => {
  it("splits on commas and spaces, strips @ and drops duplicates", () => {
    expect(parseOwners("amedia, @amedia-labs  lazee AMEDIA")).toEqual(["amedia", "amedia-labs", "lazee"]);
  });

  it("drops names GitHub would not allow", () => {
    expect(parseOwners("ok bad/name -dash")).toEqual(["ok"]);
  });
});

describe("validateCommand", () => {
  it("accepts a well-formed command", () => {
    expect(validateCommand(gh("1", "gha"), [])).toBeNull();
  });

  it("rejects bad prefixes and duplicates", () => {
    expect(validateCommand(gh("1", "Gh A"), [])).toMatch(/prefix/);
    expect(validateCommand(gh("2", "gha"), [gh("1", "gha")])).toMatch(/already used/);
  });

  it("requires an account and owners for GitHub, folders for bookmarks", () => {
    expect(validateCommand({ ...gh("1", "gha"), github: { accountId: "", owners: ["a"] } }, [])).toMatch(/account/);
    expect(validateCommand(gh("1", "gha", []), [])).toMatch(/org/);
    expect(validateCommand({ id: "b", prefix: "w", label: "Work", type: "bookmarks", bookmarks: { folderIds: [] } }, [])).toMatch(/folder/);
  });
});

describe("normalizeCommands", () => {
  it("keeps valid commands and drops broken ones and repeated prefixes", () => {
    const raw = [gh("1", "gha"), { id: "x", prefix: "nope", type: "mystery" }, gh("2", "gha"), gh("3", "ghk", ["konkord-io"])];
    expect(normalizeCommands(raw).map((c) => c.id)).toEqual(["1", "3"]);
  });

  it("returns an empty list for nothing stored", () => {
    expect(normalizeCommands(undefined)).toEqual([]);
  });
});
