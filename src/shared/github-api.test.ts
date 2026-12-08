import { describe, expect, it } from "vitest";
import { describeError, parseNextLink, reposPath } from "./github-api";

describe("parseNextLink", () => {
  it("finds the next page and stops on the last page", () => {
    const link = '<https://api.github.com/orgs/a/repos?page=2>; rel="next", <https://api.github.com/orgs/a/repos?page=9>; rel="last"';
    expect(parseNextLink(link)).toBe("https://api.github.com/orgs/a/repos?page=2");
    expect(parseNextLink('<https://api.github.com/orgs/a/repos?page=1>; rel="first"')).toBeNull();
    expect(parseNextLink(null)).toBeNull();
  });
});

describe("reposPath", () => {
  it("uses the org endpoint for organizations", () => {
    expect(reposPath("amedia", "Organization", "lazee")).toBe("/orgs/amedia/repos?type=all&per_page=100");
  });

  it("uses the authenticated endpoint for your own account so private repos are included", () => {
    expect(reposPath("Lazee", "User", "lazee")).toBe("/user/repos?affiliation=owner&visibility=all&per_page=100");
  });

  it("uses the public endpoint for other users", () => {
    expect(reposPath("someone", "User", "lazee")).toBe("/users/someone/repos?type=owner&per_page=100");
  });
});

describe("describeError", () => {
  it("explains a bad token", async () => {
    expect(await describeError(new Response("", { status: 401 }), "x")).toMatch(/invalid or has expired/);
  });

  it("points to single sign-on authorization", async () => {
    const res = new Response("", { status: 403, headers: { "x-github-sso": "required; url=https://github.com/orgs/amedia/sso?x=1" } });
    expect(await describeError(res, "“amedia”")).toBe(
      "Authorize this token for single sign-on to see “amedia”: https://github.com/orgs/amedia/sso?x=1",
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
