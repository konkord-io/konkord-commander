import { describe, expect, it } from "vitest";
import { isTabPageAddress, tabPageUrl } from "../shared/messaging";
import { isNewTabPage } from "./new-tab";

describe("isNewTabPage", () => {
  it("knows Chrome's New Tab page in its different addresses", () => {
    expect(isNewTabPage("chrome://newtab/")).toBe(true);
    expect(isNewTabPage("chrome://newtab")).toBe(true);
    expect(isNewTabPage("chrome://new-tab-page/")).toBe(true);
    expect(isNewTabPage("chrome://new-tab-page-third-party/")).toBe(true);
    expect(isNewTabPage("chrome-search://local-ntp/local-ntp.html")).toBe(true);
  });

  it("leaves other pages, including other chrome:// pages, to the fallback window", () => {
    expect(isNewTabPage("chrome://extensions/")).toBe(false);
    expect(isNewTabPage("chrome://newtab-other/")).toBe(false);
    expect(isNewTabPage("https://example.com/")).toBe(false);
    expect(isNewTabPage(undefined)).toBe(false);
  });
});

describe("isTabPageAddress", () => {
  const base = "chrome-extension://abc/palette.html";

  it("knows the takeover page, with or without a query", () => {
    expect(isTabPageAddress(tabPageUrl(base, undefined), base)).toBe(true);
    expect(isTabPageAddress(tabPageUrl(base, "/tabs "), base)).toBe(true);
  });

  it("does not take the overlay frame or another page for it", () => {
    expect(isTabPageAddress(`${base}?mode=overlay`, base)).toBe(false);
    expect(isTabPageAddress("chrome-extension://abc/options.html?mode=tab", base)).toBe(false);
    expect(isTabPageAddress("chrome://newtab/", base)).toBe(false);
    expect(isTabPageAddress(undefined, base)).toBe(false);
  });
});
