import { describe, expect, it } from "vitest";
import { apiUrl, describeError, parseLastPage, parseNextLink, reposPath, tokenCreationUrl, TOKEN_NAME_MAX } from "./github-api";

describe("parseNextLink", () => {
  it("finds the next page and stops on the last page", () => {
    const link = '<https://api.github.com/orgs/a/repos?page=2>; rel="next", <https://api.github.com/orgs/a/repos?page=9>; rel="last"';
    expect(parseNextLink(link)).toBe("https://api.github.com/orgs/a/repos?page=2");
    expect(parseNextLink('<https://api.github.com/orgs/a/repos?page=1>; rel="first"')).toBeNull();
    expect(parseNextLink(null)).toBeNull();
  });
});

describe("parseLastPage", () => {
  it("reads the last page number", () => {
    const link = '<https://api.github.com/orgs/a/repos?per_page=100&page=2>; rel="next", <https://api.github.com/orgs/a/repos?per_page=100&page=23>; rel="last"';
    expect(parseLastPage(link)).toBe(23);
  });

  it("returns null for a single page or no header", () => {
    expect(parseLastPage(null)).toBeNull();
    expect(parseLastPage('<https://api.github.com/x?page=1>; rel="first"')).toBeNull();
  });
});

describe("reposPath", () => {
  it("uses the org endpoint for organizations", () => {
    expect(reposPath("acme", "Organization", "octocat")).toBe("/orgs/acme/repos?type=all&per_page=100");
  });

  it("uses the authenticated endpoint for your own account so private repos are included", () => {
    expect(reposPath("OctoCat", "User", "octocat")).toBe("/user/repos?affiliation=owner&visibility=all&per_page=100");
  });

  it("uses the public endpoint for other users", () => {
    expect(reposPath("someone", "User", "octocat")).toBe("/users/someone/repos?type=owner&per_page=100");
  });
});

describe("describeError", () => {
  it("explains a bad token", async () => {
    expect(await describeError(new Response("", { status: 401 }), "x")).toMatch(/invalid or has expired/);
  });

  it("points to single sign-on authorization", async () => {
    const res = new Response("", { status: 403, headers: { "x-github-sso": "required; url=https://github.com/orgs/acme/sso?x=1" } });
    expect(await describeError(res, "“acme”")).toBe(
      "Authorize this token for single sign-on to see “acme”: https://github.com/orgs/acme/sso?x=1",
    );
  });

  it("reports the rate limit", async () => {
    const res = new Response("", { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "0" } });
    expect(await describeError(res, "x")).toMatch(/rate limit/);
  });

  it("reports missing access", async () => {
    expect(await describeError(new Response("", { status: 404 }), "“secret-org”")).toBe("No access to “secret-org”.");
  });
});

describe("tokenCreationUrl", () => {
  it("fills in GitHub's fine-grained token form for one owner with read access to metadata", () => {
    const url = new URL(tokenCreationUrl("acme-labs"));
    expect(url.origin + url.pathname).toBe("https://github.com/settings/personal-access-tokens/new");
    expect(url.searchParams.get("target_name")).toBe("acme-labs");
    expect(url.searchParams.get("metadata")).toBe("read");
    expect(url.searchParams.get("name")).toBe("Konkord Commander (acme-labs)");
  });

  it("keeps the token name within GitHub's limit", () => {
    const name = new URL(tokenCreationUrl("a-very-long-organisation-name-indeed")).searchParams.get("name") ?? "";
    expect(name.length).toBeLessThanOrEqual(TOKEN_NAME_MAX);
  });
});

/**
 * Checks that only GitHub's API origin is ever accepted for a request that
 * carries a token.
 */
describe("apiUrl", () => {
  it("expands a path onto the API origin", () => {
    expect(apiUrl("/user")).toBe("https://api.github.com/user");
    expect(apiUrl("/user/orgs?per_page=100")).toBe("https://api.github.com/user/orgs?per_page=100");
  });

  it("accepts a full api.github.com URL", () => {
    expect(apiUrl("https://api.github.com/user/repos?page=2")).toBe("https://api.github.com/user/repos?page=2");
  });

  it("refuses other origins", () => {
    expect(() => apiUrl("https://evil.example/user")).toThrow(/Refusing/);
    expect(() => apiUrl("https://api.github.com.evil.example/user")).toThrow(/Refusing/);
    expect(() => apiUrl("http://api.github.com/user")).toThrow(/Refusing/);
    expect(() => apiUrl("https://api.github.com:8443/user")).toThrow(/Refusing/);
    expect(() => apiUrl("//evil.example/user")).toThrow(/Refusing/);
    expect(() => apiUrl("https://github.com/user")).toThrow(/Refusing/);
  });
});
