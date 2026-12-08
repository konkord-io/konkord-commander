import { describe, expect, it } from "vitest";
import { parseQuery } from "./query";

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

  it("falls back for unknown prefixes", () => {
    expect(parseQuery("/nope x", providers, bookmarks)).toEqual({ provider: bookmarks, rest: "/nope x" });
  });

  it("does not treat a longer word as the prefix", () => {
    expect(parseQuery("/ghost", providers, bookmarks).provider).toBe(bookmarks);
  });
});
