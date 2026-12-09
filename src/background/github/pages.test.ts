import { describe, expect, it } from "vitest";
import { ownerPages } from "./pages";

describe("ownerPages", () => {
  it("lists the org tabs, including org settings", () => {
    const pages = ownerPages("acme", "Organization", false);
    expect(pages.map((p) => p.id)).toEqual(["repositories", "projects", "packages", "teams", "people", "security", "insights", "settings"]);
    expect(pages.find((p) => p.id === "people")?.url).toBe("https://github.com/orgs/acme/people");
    expect(pages.find((p) => p.id === "settings")?.url).toBe("https://github.com/organizations/acme/settings/profile");
  });

  it("lists user tabs without settings for someone else", () => {
    const pages = ownerPages("octocat", "User", false);
    expect(pages.map((p) => p.id)).toEqual(["repositories", "projects", "packages", "stars"]);
    expect(pages[0].url).toBe("https://github.com/octocat?tab=repositories");
  });

  it("adds account settings when the token belongs to that user", () => {
    expect(ownerPages("octocat", "User", true).at(-1)?.url).toBe("https://github.com/settings/profile");
  });
});
