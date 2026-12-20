import { afterEach, describe, expect, it, vi } from "vitest";
import { barFolderId, folderChoices, formFolderId, parseFormValue, refuseNeverOpenedUrl } from "./bookmark-form";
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

  it("keeps a trimmed new folder name, and drops an empty one", () => {
    expect(parseFormValue(JSON.stringify({ name: "a", url: "b", folderId: "p", newFolder: " Clients " })).newFolder).toBe("Clients");
    expect(parseFormValue(JSON.stringify({ name: "a", url: "b", folderId: "p", newFolder: "  " }))).not.toHaveProperty("newFolder");
  });
});

describe("formFolderId", () => {
  afterEach(() => vi.unstubAllGlobals());

  /**
   * Stands in for chrome.bookmarks with a folder p holding a Tools folder
   * and a bookmark, recording the folders created.
   */
  function stubBookmarks(): Array<{ id: string; parentId: string; title: string }> {
    const created: Array<{ id: string; parentId: string; title: string }> = [];
    vi.stubGlobal("chrome", {
      bookmarks: {
        getChildren: async () => [
          { id: "t", title: "Tools", parentId: "p" },
          { id: "b", title: "Clients", url: "https://clients.example.com/", parentId: "p" },
        ],
        create: async (spec: { parentId: string; title: string }) => {
          const node = { id: `new-${created.length}`, ...spec };
          created.push(node);
          return node;
        },
      },
    });
    return created;
  }

  it("is the chosen folder when no new folder is asked for", async () => {
    const created = stubBookmarks();
    expect(await formFolderId({ name: "", url: "", folderId: "p" })).toBe("p");
    expect(created).toHaveLength(0);
  });

  it("creates the new folder inside the chosen one", async () => {
    const created = stubBookmarks();
    expect(await formFolderId({ name: "", url: "", folderId: "p", newFolder: "Clients" })).toBe("new-0");
    expect(created).toEqual([{ id: "new-0", parentId: "p", title: "Clients" }]);
  });

  it("reuses a folder of that name already there", async () => {
    const created = stubBookmarks();
    expect(await formFolderId({ name: "", url: "", folderId: "p", newFolder: "tools" })).toBe("t");
    expect(created).toHaveLength(0);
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
