import { describe, expect, it } from "vitest";
import { compileExcludes, describeExclude, excludePatternFor, EXCLUDE_EXAMPLE, excludeTest, MAX_HISTORY_EXCLUDES, splitExcludes } from "./history-filters";
import { normalizeSettings } from "./settings";

describe("splitExcludes", () => {
  it("keeps one trimmed filter per line and drops blank lines", () => {
    expect(splitExcludes("  a\\.b  \n\n   \nc/d\n")).toEqual(["a\\.b", "c/d"]);
  });

  it("caps the number of filters", () => {
    const text = Array.from({ length: MAX_HISTORY_EXCLUDES + 5 }, (_, i) => `x${i}`).join("\n");
    expect(splitExcludes(text)).toHaveLength(MAX_HISTORY_EXCLUDES);
  });
});

describe("compileExcludes", () => {
  it("reports invalid lines with their line number and error", () => {
    const [ok, bad] = compileExcludes(["pull/", "pull/(["]);
    expect(ok.regex).toBeInstanceOf(RegExp);
    expect(ok.error).toBeNull();
    expect(bad.line).toBe(2);
    expect(bad.regex).toBeNull();
    expect(bad.error).toBeTruthy();
  });
});

describe("excludeTest", () => {
  it("hides GitHub pull requests with the example filter, but not the repo", () => {
    const excluded = excludeTest([EXCLUDE_EXAMPLE]);
    expect(excluded("https://github.com/acme/porter/pull/644")).toBe(true);
    expect(excluded("https://github.com/acme/porter/pull/635/changes#diff-a494")).toBe(true);
    expect(excluded("https://github.com/acme/porter")).toBe(false);
    expect(excluded("https://github.com/acme/porter/pulls")).toBe(false);
  });

  it("ignores case", () => {
    expect(excludeTest(["octocat"])("https://example.com/OctoCat")).toBe(true);
  });

  it("skips invalid filters instead of failing", () => {
    const excluded = excludeTest(["([", "acme"]);
    expect(excluded("https://acme.test/")).toBe(true);
    expect(excluded("https://example.com/")).toBe(false);
  });

  it("hides nothing without filters", () => {
    expect(excludeTest([])("https://acme.test/")).toBe(false);
  });
});

describe("historyExcludes setting", () => {
  it("defaults to no filters", () => {
    expect(normalizeSettings({}).historyExcludes).toEqual([]);
  });

  it("keeps only non-empty strings", () => {
    expect(normalizeSettings({ historyExcludes: [" pull/ ", "", 3, null, "acme"] }).historyExcludes).toEqual(["pull/", "acme"]);
    expect(normalizeSettings({ historyExcludes: "pull/" }).historyExcludes).toEqual([]);
  });
});

describe("excludePatternFor", () => {
  it("writes the address without scheme and www, escaped", () => {
    expect(excludePatternFor("https://www.github.com/acme/porter/pull/603?tab=files")).toBe("github\\.com/acme/porter/pull/603\\?tab=files");
  });

  it("matches the page it was made from, and dots only as dots", () => {
    const test = excludeTest([excludePatternFor("https://a.b/x(1)")]);
    expect(test("https://a.b/x(1)")).toBe(true);
    expect(test("https://axb/x(1)")).toBe(false);
  });
});

describe("describeExclude", () => {
  it("names a whole site", () => {
    expect(describeExclude("google\\.no/")).toBe("Everything on google.no");
  });

  it("names a page with any query", () => {
    expect(describeExclude("acme\\.test/search(?:[?#]|$)")).toBe("Every acme.test/search page, any query");
  });

  it("names any other plain address", () => {
    expect(describeExclude("github\\.com/acme/porter/")).toBe("Addresses containing github.com/acme/porter/");
  });

  it("leaves a real regular expression to be shown as it is", () => {
    expect(describeExclude("github\\.com/[^/]+/[^/]+/pull/")).toBeNull();
    expect(describeExclude("/(login|logout)")).toBeNull();
  });
});
