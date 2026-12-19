import { describe, expect, it } from "vitest";
import type { ResultItem } from "../../shared/types";
import { folderHolding, moveRefusal, resolvePicks } from "./bookmark-picks";
import { buildIndex } from "./bookmark-tree";

type Node = chrome.bookmarks.BookmarkTreeNode;

/**
 * Builds a bookmark node for the test tree.
 */
function bm(id: string, title: string): Node {
  return { id, title, url: `https://${id}.acme.test/` } as Node;
}

/**
 * Builds a folder node for the test tree.
 */
function dir(id: string, title: string, children: Node[]): Node {
  return { id, title, children } as Node;
}

const index = buildIndex([
  dir("0", "", [
    dir("1", "Bookmarks bar", [
      dir("10", "Work", [dir("11", "Deploys", [bm("100", "Argo CD"), dir("12", "Old", [bm("101", "Jenkins")])]), bm("102", "Acme Dashboard"), bm("103", "Sentry")]),
      bm("104", "Octocat"),
    ]),
    dir("2", "Other bookmarks", [dir("20", "Archive", [])]),
  ]),
]);

/**
 * Builds the row a picked bookmark or folder stands for.
 */
function row(id: string, folder = false): ResultItem {
  return { id, providerId: "bookmarks", title: id, subtitle: "", titleMatches: [], subtitleMatches: [], detailMatches: [], ...(folder ? { folder: true } : {}) };
}

describe("resolvePicks", () => {
  it("opens the picked bookmarks first, then those inside picked folders at any depth, each once", () => {
    const picks = resolvePicks(index, [row("103"), row("11", true), row("101")]);
    expect(picks.bookmarks.map((b) => b.id)).toEqual(["103", "101"]);
    expect(picks.folders.map((f) => f.id)).toEqual(["11"]);
    expect(picks.opens.map((b) => b.id)).toEqual(["103", "101", "100"]);
  });

  it("skips bookmarks and folders that are gone", () => {
    const picks = resolvePicks(index, [row("999"), row("98", true), row("102")]);
    expect(picks.bookmarks.map((b) => b.id)).toEqual(["102"]);
    expect(picks.folders).toEqual([]);
  });
});

describe("folderHolding", () => {
  it("names the folder every pick sits right in", () => {
    expect(folderHolding(resolvePicks(index, [row("102"), row("11", true), row("103")]))).toBe("10");
  });

  it("names none when the picks lie in different folders", () => {
    expect(folderHolding(resolvePicks(index, [row("102"), row("104")]))).toBeUndefined();
  });
});

describe("moveRefusal", () => {
  const deploys = resolvePicks(index, [row("11", true)]).folders;

  it("refuses moving a folder into itself or into a folder inside it", () => {
    expect(moveRefusal(index, deploys, "11")).toBe("Can't move “Deploys” into itself");
    expect(moveRefusal(index, deploys, "12")).toBe("Can't move “Deploys” into a folder inside it");
  });

  it("allows any other folder", () => {
    expect(moveRefusal(index, deploys, "10")).toBeUndefined();
    expect(moveRefusal(index, deploys, "20")).toBeUndefined();
    expect(moveRefusal(index, [], "11")).toBeUndefined();
  });
});
