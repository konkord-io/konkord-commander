import { describe, expect, it } from "vitest";
import { buildIndex, folderPath, folderSummary, listFolder, matchFolders, placeDetail, searchPool, type BookmarkIndex, type FolderNode } from "./bookmark-tree";

type Node = chrome.bookmarks.BookmarkTreeNode;

/**
 * Builds a bookmark node for the test tree.
 */
function bm(id: string, title: string, url = `https://${id}.acme.test/`): Node {
  return { id, title, url } as Node;
}

/**
 * Builds a folder node for the test tree.
 */
function dir(id: string, title: string, children: Node[], folderType?: string): Node {
  return { id, title, children, ...(folderType ? { folderType } : {}) } as Node;
}

const TREE: Node[] = [
  dir("0", "", [
    dir(
      "1",
      "Bookmarks bar",
      [
        dir("10", "Work", [
          dir("11", "Acme Platform", [
            dir("12", "Prod", [bm("100", "Grafana – prod"), bm("101", "Argo CD – prod")]),
            dir("13", "Staging", [bm("102", "Grafana – staging")]),
            bm("103", "Acme Platform docs"),
          ]),
          dir("14", "Design", [bm("104", "Acme design system")]),
          bm("105", "Acme Dashboard"),
        ]),
        dir("20", "Reading", [bm("106", "Hacker News"), dir("21", "Read later", [bm("107", "Grafana dashboards that scale")])]),
        bm("108", "GitHub", "https://github.com/octocat"),
        bm("109", "Mail"),
        bm("110", "Bookmarklet", "javascript:alert(1)"),
      ],
      "bookmarks-bar",
    ),
    dir("2", "Other bookmarks", [dir("30", "Recipes", [bm("111", "Sourdough basics")]), bm("112", "Octocat wiki")], "other"),
    dir("3", "Mobile bookmarks", [], "mobile"),
  ]),
];

const index: BookmarkIndex = buildIndex(TREE);

/**
 * Lists the ids of folders, to compare order in assertions.
 */
const ids = (list: { id: string }[] | null): string[] | null => (list ? list.map((n) => n.id) : null);

/**
 * Looks up a folder of the test tree by id.
 */
const folder = (id: string): FolderNode => index.folders.get(id) as FolderNode;

describe("buildIndex", () => {
  it("counts bookmarks and folders at any depth, leaving out bookmarklets", () => {
    expect(folderSummary(folder("10"))).toBe("6 bookmarks · 4 folders");
    expect(folderSummary(folder("13"))).toBe("1 bookmark");
    expect(folderSummary(folder("3"))).toBe("0 bookmarks");
    expect(index.byId.has("110")).toBe(false);
  });

  it("keeps each bookmark's folder and full path", () => {
    expect(index.byId.get("100")).toMatchObject({ parentId: "12", folderIds: ["0", "1", "10", "11", "12"], path: "Bookmarks bar / Work / Acme Platform / Prod" });
    expect(index.barId).toBe("1");
    expect(index.top).toEqual(["1", "2", "3"]);
  });
});

describe("listFolder", () => {
  it("shows the bookmarks bar at the top, folders first, then Other bookmarks when it holds anything", () => {
    const top = listFolder(index, [], []);
    expect(ids(top.folders)).toEqual(["10", "20"]);
    expect(ids(top.bookmarks)).toEqual(["108", "109"]);
    expect(ids(top.after)).toEqual(["2"]);
  });

  it("lists a folder's own subfolders, then its bookmarks, in Chrome's order", () => {
    const work = listFolder(index, [], [folder("10")]);
    expect(ids(work.folders)).toEqual(["11", "14"]);
    expect(ids(work.bookmarks)).toEqual(["105"]);
  });

  it("starts a one-folder command inside its folder, and lists the folders of a command with several", () => {
    expect(ids(listFolder(index, ["11"], []).folders)).toEqual(["12", "13"]);
    expect(ids(listFolder(index, ["11"], []).bookmarks)).toEqual(["103"]);
    expect(ids(listFolder(index, ["11", "20"], []).folders)).toEqual(["11", "20"]);
    expect(listFolder(index, ["11", "20"], []).bookmarks).toEqual([]);
  });

  it("treats a command whose other folders are gone as a one-folder command", () => {
    expect(ids(listFolder(index, ["11", "gone"], []).folders)).toEqual(["12", "13"]);
  });
});

describe("folderPath", () => {
  it("steps from the top of all bookmarks, without the bookmarks bar", () => {
    expect(ids(folderPath(index, [], "12"))).toEqual(["10", "11", "12"]);
    expect(ids(folderPath(index, [], "2"))).toEqual(["2"]);
    expect(folderPath(index, [], "1")).toEqual([]);
    expect(folderPath(index, [], undefined)).toEqual([]);
    expect(folderPath(index, [], "nope")).toBeNull();
  });

  it("stops at a one-folder command's folder and refuses folders outside it", () => {
    expect(ids(folderPath(index, ["11"], "12"))).toEqual(["12"]);
    expect(folderPath(index, ["11"], "11")).toEqual([]);
    expect(folderPath(index, ["11"], "10")).toBeNull();
    expect(folderPath(index, ["11"], "20")).toBeNull();
  });

  it("starts from the outermost of several command folders", () => {
    expect(ids(folderPath(index, ["11", "20"], "12"))).toEqual(["11", "12"]);
    expect(ids(folderPath(index, ["11", "20"], "20"))).toEqual(["20"]);
    expect(ids(folderPath(index, ["12", "11"], "12"))).toEqual(["11", "12"]);
    expect(folderPath(index, ["11", "20"], "14")).toBeNull();
  });
});

describe("placeDetail", () => {
  const prod = ["0", "1", "10", "11", "12"];

  it("keeps the full path at the top of all bookmarks, with the bar's prefix trimmable", () => {
    expect(placeDetail(index, [], [], prod)).toEqual({ text: "Bookmarks bar / Work / Acme Platform / Prod", trim: "Bookmarks bar / ".length });
    expect(placeDetail(index, [], [], ["0", "1"])).toEqual({ text: "Bookmarks bar" });
    expect(placeDetail(index, [], [], ["0", "2"])).toEqual({ text: "Other bookmarks" });
  });

  it("writes paths below the folder you are in", () => {
    expect(placeDetail(index, [], [folder("10")], prod).text).toBe("Acme Platform / Prod");
    expect(placeDetail(index, [], [folder("10"), folder("11"), folder("12")], prod).text).toBe("");
  });

  it("writes paths below a one-folder command's folder, and from the folder of a command with several", () => {
    expect(placeDetail(index, ["11"], [], prod).text).toBe("Prod");
    expect(placeDetail(index, ["11", "20"], [], prod).text).toBe("Acme Platform / Prod");
  });
});

describe("searchPool", () => {
  it("searches a folder and everything below it", () => {
    const pool = searchPool(index, [], [folder("11")]);
    expect(ids(pool.folders)).toEqual(["12", "13"]);
    expect(ids(pool.bookmarks)).toEqual(["100", "101", "102", "103"]);
  });

  it("searches every folder but Chrome's root and the bar at the top", () => {
    expect(ids(searchPool(index, [], []).folders)).toEqual(["10", "11", "12", "13", "14", "20", "21", "2", "30", "3"]);
  });

  it("keeps a command's search inside its folders", () => {
    expect(ids(searchPool(index, ["11"], []).folders)).toEqual(["12", "13"]);
    expect(ids(searchPool(index, ["11", "20"], []).folders)).toEqual(["11", "12", "13", "20", "21"]);
    expect(ids(searchPool(index, ["20"], []).bookmarks)).toEqual(["106", "107"]);
  });
});

describe("matchFolders", () => {
  /**
   * Matches the folders of all bookmarks against the typed words.
   */
  const find = (query: string): string[] => {
    const pool = searchPool(index, [], []).folders;
    return matchFolders(pool, query.split(" "), (f) => placeDetail(index, [], [], f.ancestors).text, 0.45).map((r) => r.item.id);
  };

  it("finds folders by name, not the folders inside a match", () => {
    expect(find("prod")).toEqual(["12"]);
    expect(find("acme")).toEqual(["11"]);
  });

  it("lets other words match where the folder lies", () => {
    expect(find("work prod")).toEqual(["12"]);
    expect(find("reading prod")).toEqual([]);
  });

  it("highlights the name", () => {
    const pool = searchPool(index, [], []).folders;
    const [hit] = matchFolders(pool, ["stag"], (f) => placeDetail(index, [], [], f.ancestors).text, 0.45);
    expect(hit.positions[0]).toEqual([0, 1, 2, 3]);
  });
});

describe("bookmarks that never open", () => {
  it("leaves javascript: and data: bookmarks out of the index in any spelling", () => {
    const small = buildIndex([
      dir("0", "", [
        dir(
          "1",
          "Bookmarks bar",
          [
            bm("1a", "Bookmarklet", "JavaScript:alert(1)"),
            bm("1b", "Spaced", " javascript:alert(1)"),
            bm("1c", "Inline page", "data:text/html,<b>x</b>"),
            bm("1d", "Flags", "chrome://flags"),
            bm("1e", "Notes", "file:///Users/octocat/notes.html"),
            bm("1f", "Acme", "https://acme.test/"),
          ],
          "bookmarks-bar",
        ),
      ]),
    ]);
    expect([...small.byId.keys()].sort()).toEqual(["1d", "1e", "1f"]);
  });
});
