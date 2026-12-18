import { describe, expect, it } from "vitest";
import { excludePatternFor } from "../shared/history-filters";
import { COMMON_EXCLUDES, excludeExamples, excludeMatch, reachesBeyondDomain } from "./exclude-form";

describe("excludeMatch", () => {
  const url = "https://accounts.google.no/accounts/SetSID?ssdc=1&sid=abc";

  it("covers the whole address for the pattern made from it", () => {
    const found = excludeMatch(excludePatternFor(url), url);
    expect(found).toEqual({ start: "https://".length, end: url.length });
  });

  it("covers only the part a shortened pattern matches, ignoring case", () => {
    expect(excludeMatch("GOOGLE\\.no/accounts/", url)).toEqual({ start: 17, end: 36 });
  });

  it("says when the pattern does not match the page", () => {
    expect(excludeMatch("github\\.com", url)).toBeNull();
  });

  it("returns the browser's error for a pattern that is not valid", () => {
    expect(excludeMatch("accounts(", url)).toHaveProperty("error");
  });
});

describe("excludeExamples", () => {
  it("suggests patterns for the page from narrow to broad, then common ones", () => {
    const examples = excludeExamples("https://www.github.com/acme/porter/pull/603?tab=files");
    expect(examples.slice(0, 6)).toEqual([
      { label: "This exact page", pattern: "github\\.com/acme/porter/pull/603\\?tab=files" },
      { label: "This page with any query", pattern: "github\\.com/acme/porter/pull/603" },
      { label: "Everything under /acme/porter/pull/", pattern: "github\\.com/acme/porter/pull/" },
      { label: "Everything under /acme/porter/", pattern: "github\\.com/acme/porter/" },
      { label: "Everything under /acme/", pattern: "github\\.com/acme/" },
      { label: "Everything on github.com", pattern: "github\\.com/" },
    ]);
    expect(examples.map((e) => e.label)).toContain("GitHub pull requests");
  });

  it("leaves out common patterns that do not match the page", () => {
    const labels = excludeExamples("https://acme.cloudflareaccess.com/cdn-cgi/access/refresh-identity?success=true").map((e) => e.label);
    expect(labels).toContain("Any address with a query string");
    expect(labels).not.toContain("GitHub pull requests");
    expect(labels).not.toContain("Local development");
  });

  it("offers the whole domain for a subdomain", () => {
    const labels = excludeExamples("https://accounts.google.no/accounts/SetSID?ssdc=1").map((e) => e.label);
    expect(labels).toContain("Everything on accounts.google.no");
    expect(labels).toContain("All of google.no and its subdomains");
    expect(excludeExamples("https://news.bbc.co.uk/sport").map((e) => e.label)).toContain("All of bbc.co.uk and its subdomains");
  });

  it("matches the page it is about with every page example", () => {
    const url = "https://accounts.google.no/accounts/SetSID?ssdc=1";
    const own = excludeExamples(url).filter((e) => !COMMON_EXCLUDES.includes(e));
    for (const e of own) expect(excludeMatch(e.pattern, url), e.label).not.toBeNull();
  });

  it("has only valid common patterns that match what they describe", () => {
    const samples: Record<string, string> = {
      "GitHub pull requests": "https://github.com/acme/porter/pull/1",
      "Google searches": "https://www.google.co.uk/search?q=porter",
      "Sign-in and sign-out pages": "https://acme.test/login?next=/",
      "Local development": "http://localhost:5173/app",
      "Any address with a query string": "https://acme.test/page?x=1",
    };
    for (const e of COMMON_EXCLUDES) {
      expect(excludeMatch(e.pattern, samples[e.label]), e.label).toHaveProperty("start");
    }
    expect(excludeMatch(COMMON_EXCLUDES[2].pattern, "https://acme.test/loginpage")).toBeNull();
  });
});

describe("reachesBeyondDomain", () => {
  const url = "https://acme.cloudflareaccess.com/cdn-cgi/access/refresh-identity?success=true";
  const reach = (pattern: string, u = url) => {
    const found = excludeMatch(pattern, u);
    if (!found || !("start" in found)) throw new Error(`no match for ${pattern}`);
    return reachesBeyondDomain(u, found);
  };

  it("warns when the match leaves out the domain", () => {
    expect(reach("/access/")).toBe("cloudflareaccess.com");
    expect(reach("\\?.")).toBe("cloudflareaccess.com");
    expect(reach("cloudflareaccess")).toBe("cloudflareaccess.com");
  });

  it("is quiet when the match covers the domain", () => {
    expect(reach("acme\\.cloudflareaccess\\.com/cdn-cgi/")).toBeNull();
    expect(reach("cloudflareaccess\\.com/")).toBeNull();
    expect(reach("bbc\\.co\\.uk/", "https://news.bbc.co.uk/sport")).toBeNull();
    expect(reach("co\\.uk/", "https://news.bbc.co.uk/sport")).toBe("bbc.co.uk");
  });

  it("covers every example made for the page", () => {
    for (const e of excludeExamples(url).filter((x) => !COMMON_EXCLUDES.includes(x))) expect(reach(e.pattern), e.label).toBeNull();
  });
});
