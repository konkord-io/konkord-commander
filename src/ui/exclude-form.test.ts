import { describe, expect, it } from "vitest";
import { excludePatternFor } from "../shared/history-filters";
import { excludeMatch, hideChoices, reachesBeyondDomain } from "./exclude-form";

describe("excludeMatch", () => {
  const url = "https://accounts.google.no/accounts/SetSID?ssdc=1&sid=abc";

  it("covers the whole address for the pattern made from it", () => {
    expect(excludeMatch(excludePatternFor(url), url)).toEqual({ start: "https://".length, end: url.length });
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

describe("hideChoices", () => {
  const url = "https://acme.cloudflareaccess.com/cdn-cgi/access/refresh-identity?success=true";
  const thisPage = excludePatternFor(url);

  it("offers the page with any query, the two closest folders, the site, the domain and only this page", () => {
    expect(hideChoices(url, thisPage)).toEqual([
      { label: "Every acme.cloudflareaccess.com/cdn-cgi/access/refresh-identity page, any query", pattern: "acme\\.cloudflareaccess\\.com/cdn-cgi/access/refresh-identity(?:[?#]|$)" },
      { label: "Everything under /cdn-cgi/access/", pattern: "acme\\.cloudflareaccess\\.com/cdn-cgi/access/" },
      { label: "Everything under /cdn-cgi/", pattern: "acme\\.cloudflareaccess\\.com/cdn-cgi/" },
      { label: "Everything on acme.cloudflareaccess.com", pattern: "acme\\.cloudflareaccess\\.com/" },
      { label: "Everything on cloudflareaccess.com and its subdomains", pattern: "cloudflareaccess\\.com/" },
      { label: "Only this page", pattern: thisPage },
    ]);
  });

  it("leaves out www, folders a page does not have, and a domain that is the site", () => {
    const labels = hideChoices("https://www.acme.test/page", "acme\\.test/page").map((c) => c.label);
    expect(labels).toEqual(["Everything on acme.test", "Only this page"]);
  });

  it("offers every search for a search page, without other pages that start the same", () => {
    const searches = "https://www.google.com/search?q=mui+form+fields&sourceid=chrome";
    const [first] = hideChoices(searches, excludePatternFor(searches));
    expect(first.label).toBe("Every google.com/search page, any query");
    expect(excludeMatch(first.pattern, "https://www.google.com/search?q=other")).not.toBeNull();
    expect(excludeMatch(first.pattern, "https://www.google.com/search")).not.toBeNull();
    expect(excludeMatch(first.pattern, "https://www.google.com/searchsettings")).toBeNull();
  });

  it("offers no any-query choice for a page without a query", () => {
    expect(hideChoices("https://acme.test/docs/page", "x").map((c) => c.label)).toEqual(["Everything under /docs/", "Everything on acme.test", "Only this page"]);
  });

  it("keeps two-part endings whole", () => {
    const labels = hideChoices("https://news.bbc.co.uk/sport", "x").map((c) => c.label);
    expect(labels).toContain("Everything on bbc.co.uk and its subdomains");
  });

  it("offers only this page for an address that is not a web page", () => {
    expect(hideChoices("chrome://settings/", "settings")).toEqual([{ label: "Only this page", pattern: "settings" }]);
  });

  it("matches the page with every choice, without reaching other sites", () => {
    for (const c of hideChoices(url, thisPage)) {
      const found = excludeMatch(c.pattern, url);
      if (!found || !("start" in found)) throw new Error(`${c.label} does not match`);
      expect(reachesBeyondDomain(url, found), c.label).toBeNull();
    }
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
});
