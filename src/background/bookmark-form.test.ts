import { describe, expect, it } from "vitest";
import { barFolderId, folderChoices, parseFormValue, refuseNeverOpenedUrl } from "./bookmark-form";
import { isBookmarkable } from "./providers/bookmarks";

/**
 * Builds a small bookmark tree: the untitled root with the bookmarks bar
 * (holding Projects › Styx and a bookmark) and Other bookmarks.
 */
function tree(): chrome.bookmarks.BookmarkTreeNode[] {
  return [
    {
      id: "0",
      title: "",
      children: [
        {
          id: "1",
          title: "Bookmarks bar",
          folderType: "bookmarks-bar",
          children: [
            { id: "p", title: "Projects", children: [{ id: "s", title: "Styx", children: [] }] },
            { id: "b", title: "A bookmark", url: "https://acme.test/" },
          ],
        },
        { id: "2", title: "Other bookmarks", children: [] },
      ],
    },
  ] as chrome.bookmarks.BookmarkTreeNode[];
}

describe("folderChoices", () => {
  it("lists every folder in tree order with its full path, without the root or bookmarks", () => {
    expect(folderChoices(tree())).toEqual([
      { id: "1", path: "Bookmarks bar" },
      { id: "p", path: "Bookmarks bar / Projects" },
      { id: "s", path: "Bookmarks bar / Projects / Styx" },
      { id: "2", path: "Other bookmarks" },
    ]);
  });
});

describe("barFolderId", () => {
  it("finds the bookmarks bar by its folder type", () => {
    const t = tree();
    t[0].children![0].id = "bar";
    expect(barFolderId(t)).toBe("bar");
  });
});

describe("parseFormValue", () => {
  it("trims the name and URL", () => {
    expect(parseFormValue(JSON.stringify({ name: "  Acme ", url: " acme.test ", folderId: "p" }))).toEqual({ name: "Acme", url: "acme.test", folderId: "p" });
  });

  it("refuses broken input and a missing folder", () => {
    expect(() => parseFormValue("not json")).toThrow(/could not be read/);
    expect(() => parseFormValue(JSON.stringify({ name: "x", url: "y", folderId: "" }))).toThrow(/Choose a folder/);
  });
});

describe("isBookmarkable", () => {
  it("allows normal pages and leaves out the New Tab page, blank and extension pages", () => {
    expect(isBookmarkable("https://acme.test/")).toBe(true);
    expect(isBookmarkable("chrome://settings/")).toBe(true);
    expect(isBookmarkable("chrome://newtab/")).toBe(false);
    expect(isBookmarkable("about:blank")).toBe(false);
    expect(isBookmarkable("chrome-extension://abc/options.html")).toBe(false);
    expect(isBookmarkable(undefined)).toBe(false);
  });
});

describe("refuseNeverOpenedUrl", () => {
  it("refuses javascript: and data: links in any spelling", () => {
    for (const url of ["javascript:alert(1)", " JavaScript:alert(1)", "java\tscript:alert(1)", "data:text/html,<b>x</b>", "DATA:text/plain,x"]) {
      expect(() => refuseNeverOpenedUrl(url, url), url).toThrow(/javascript: or data:/);
    }
  });

  it("keeps web, chrome:// and file:// bookmarks and bare addresses", () => {
    for (const url of ["https://acme.test/", "acme.test", "chrome://flags", "file:///Users/octocat/notes.html"]) {
      expect(() => refuseNeverOpenedUrl(url, url), url).not.toThrow();
    }
  });
});
