import { describe, expect, it } from "vitest";
import { commandHeadLength, isCommandQuery, isEmptyQuery, parseQuery, splitCommand } from "./query";

interface TestProvider {
  id: string;
  prefix?: string;
}

const bookmarks: TestProvider = { id: "bookmarks" };
const github: TestProvider = { id: "gh", prefix: "gh" };
const providers = [bookmarks, github];

describe("parseQuery", () => {
  it("routes plain text to the default provider", () => {
    expect(parseQuery("react docs", providers, bookmarks)).toEqual({ provider: bookmarks, rest: "react docs" });
  });

  it("routes a known prefix and strips it", () => {
    expect(parseQuery("/gh repo-", providers, bookmarks)).toEqual({ provider: github, rest: "repo-" });
  });

  it("routes a bare prefix with an empty remainder", () => {
    expect(parseQuery("/gh", providers, bookmarks)).toEqual({ provider: github, rest: "" });
  });

  it("reports unknown prefixes", () => {
    expect(parseQuery("/nope x", providers, bookmarks)).toEqual({ provider: bookmarks, rest: "/nope x", unknownPrefix: "nope" });
    expect(parseQuery("/nope", providers, bookmarks)).toEqual({ provider: bookmarks, rest: "/nope", unknownPrefix: "nope" });
  });

  it("does not treat a longer word as the prefix", () => {
    expect(parseQuery("/ghost", providers, bookmarks).provider).toBe(bookmarks);
  });
});

describe("another command symbol", () => {
  it("routes commands typed with the chosen symbol", () => {
    expect(parseQuery(">gh repo-", providers, bookmarks, ">")).toEqual({ provider: github, rest: "repo-" });
  });

  it("searches normally for text starting with the default slash", () => {
    expect(parseQuery("/gh repo-", providers, bookmarks, ">")).toEqual({ provider: bookmarks, rest: "/gh repo-" });
  });

  it("splits a command from what follows it", () => {
    expect(splitCommand(":history  foo bar", ":")).toEqual({ name: "history", rest: "foo bar" });
    expect(splitCommand("history foo", ":")).toBeUndefined();
  });
});

describe("isCommandQuery", () => {
  it("is true while a command is being typed", () => {
    expect(isCommandQuery("/", "/")).toBe(true);
    expect(isCommandQuery("/gh", "/")).toBe(true);
    expect(isCommandQuery("!gh", "!")).toBe(true);
  });

  it("is false once a space follows the command, or without the symbol", () => {
    expect(isCommandQuery("/gha ", "/")).toBe(false);
    expect(isCommandQuery("/gha porter", "/")).toBe(false);
    expect(isCommandQuery("jira", "/")).toBe(false);
    expect(isCommandQuery("/gh", ">")).toBe(false);
  });
});

describe("isEmptyQuery", () => {
  it("ignores the command", () => {
    expect(isEmptyQuery("", "/")).toBe(true);
    expect(isEmptyQuery("/gha ", "/")).toBe(true);
    expect(isEmptyQuery(";gha ", ";")).toBe(true);
    expect(isEmptyQuery("/gha porter", "/")).toBe(false);
    expect(isEmptyQuery("jira", "/")).toBe(false);
  });
});

describe("commandHeadLength", () => {
  it("measures the command and the space after it", () => {
    expect(commandHeadLength("/history foo", "/")).toBe(9);
    expect(commandHeadLength(">history foo", ">")).toBe(9);
    expect(commandHeadLength("/history", "/")).toBe(0);
    expect(commandHeadLength("history foo", "/")).toBe(0);
  });
});
