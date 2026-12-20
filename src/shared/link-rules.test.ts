import { describe, expect, it } from "vitest";
import { SHORTCUTS_PAGE } from "./chrome-commands";
import { isNeverOpened, isOwnChromeLink, isWebUrl, parseLink, storedLink, webLink } from "./link-rules";

describe("parseLink", () => {
  it("parses absolute URLs after trimming and refuses anything else", () => {
    expect(parseLink("  https://acme.test/a  ")?.href).toBe("https://acme.test/a");
    expect(parseLink("acme.test")).toBeNull();
    expect(parseLink("")).toBeNull();
    expect(parseLink(undefined)).toBeNull();
    expect(parseLink(42)).toBeNull();
  });
});

describe("isNeverOpened", () => {
  it("refuses javascript: and data: URLs in any spelling", () => {
    expect(isNeverOpened("javascript:alert(1)")).toBe(true);
    expect(isNeverOpened("JavaScript:alert(1)")).toBe(true);
    expect(isNeverOpened("  javascript:alert(1)")).toBe(true);
    expect(isNeverOpened("java\tscript:alert(1)")).toBe(true);
    expect(isNeverOpened("java\nscript:alert(1)")).toBe(true);
    expect(isNeverOpened("\u0000javascript:alert(1)")).toBe(true);
    expect(isNeverOpened("data:text/html,<b>x</b>")).toBe(true);
    expect(isNeverOpened("DATA:text/html,x")).toBe(true);
  });

  it("refuses text that is no URL", () => {
    expect(isNeverOpened("not a url")).toBe(true);
    expect(isNeverOpened("")).toBe(true);
  });

  it("lets other schemes through", () => {
    expect(isNeverOpened("https://acme.test/")).toBe(false);
    expect(isNeverOpened("file:///Users/octocat/notes.txt")).toBe(false);
    expect(isNeverOpened("chrome://settings/")).toBe(false);
  });
});

describe("isWebUrl", () => {
  it("accepts only http and https", () => {
    expect(isWebUrl("https://acme.test/")).toBe(true);
    expect(isWebUrl("HTTP://acme.test/")).toBe(true);
    expect(isWebUrl(" https://acme.test/ ")).toBe(true);
    expect(isWebUrl("file:///etc/hosts")).toBe(false);
    expect(isWebUrl("chrome://settings/")).toBe(false);
    expect(isWebUrl("ftp://acme.test/")).toBe(false);
    expect(isWebUrl("javascript:alert(1)")).toBe(false);
  });
});

describe("isOwnChromeLink", () => {
  it("accepts the extension's own chrome:// links exactly", () => {
    expect(isOwnChromeLink(SHORTCUTS_PAGE)).toBe(true);
    expect(isOwnChromeLink("CHROME://extensions/shortcuts")).toBe(true);
  });

  it("refuses other chrome:// pages", () => {
    expect(isOwnChromeLink("chrome://extensions/")).toBe(false);
    expect(isOwnChromeLink("chrome://settings/")).toBe(false);
    expect(isOwnChromeLink("chrome://extensions/shortcuts/../")).toBe(false);
    expect(isOwnChromeLink("chrome://extensions/shortcuts?x=1")).toBe(false);
  });
});

describe("webLink", () => {
  it("gives the URL to open for web pages and own chrome:// links", () => {
    expect(webLink("https://acme.test/a?b=1")).toBe("https://acme.test/a?b=1");
    expect(webLink("  http://acme.test")).toBe("http://acme.test/");
    expect(webLink(SHORTCUTS_PAGE)).toBe(SHORTCUTS_PAGE);
  });

  it("refuses everything else", () => {
    expect(webLink("file:///etc/hosts")).toBeNull();
    expect(webLink("chrome://settings/")).toBeNull();
    expect(webLink("javascript:alert(1)")).toBeNull();
    expect(webLink("data:text/html,x")).toBeNull();
    expect(webLink("chrome-extension://abc/options.html")).toBeNull();
    expect(webLink("acme.test")).toBeNull();
  });
});

describe("storedLink", () => {
  it("allows any scheme a bookmark or history page holds", () => {
    expect(storedLink("file:///Users/octocat/notes.txt")).toBe("file:///Users/octocat/notes.txt");
    expect(storedLink("chrome://settings/")).toBe("chrome://settings/");
    expect(storedLink("https://acme.test/")).toBe("https://acme.test/");
  });

  it("still refuses javascript:, data: and non-URLs", () => {
    expect(storedLink("javascript:alert(1)")).toBeNull();
    expect(storedLink(" Data:text/html,x")).toBeNull();
    expect(storedLink("nope")).toBeNull();
  });
});
