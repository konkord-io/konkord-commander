import { describe, expect, it } from "vitest";
import { dangerQuestion, folderActions, groupActions, openAllQuestion, PICKED_BOOKMARKS_ACTION, PICKED_TABS_ACTION, pickedBookmarksActions, pickedTabsActions, stackActions, stackRuleIndex } from "./container-actions";
import type { ActionDef } from "./types";
import type { BookmarkFormSpec } from "./types";

const form: BookmarkFormSpec = { title: "New bookmark", name: "", url: "", folderId: "7", folders: [{ id: "7", path: "Bookmarks bar / Work" }] };

/**
 * Builds n distinct example addresses for a stack.
 */
function urls(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `https://github.com/acme/web/pull/${i + 1}`);
}

describe("stackActions", () => {
  it("lists the approved actions in order, with the stack's page count", () => {
    const actions = stackActions(urls(3), 3);
    expect(actions.map((a) => a.label)).toEqual(["Open all 3 pages", "Open all in a new window", "Copy the 3 URLs", "Edit this stack", "Remove all 3 from history"]);
    expect(actions.map((a) => a.kind)).toEqual(["open", "open", "copy", "open", "run"]);
  });

  it("drops \"all\" and the count for a stack of one page", () => {
    expect(stackActions(urls(1), 1).map((a) => a.label)).toEqual(["Open the page", "Open in a new window", "Copy the URL", "Edit this stack", "Remove from history"]);
  });

  it("copies one URL per line and asks before removing", () => {
    const [, , copy, , remove] = stackActions(urls(2), 2);
    expect(copy.text).toBe("https://github.com/acme/web/pull/1\nhttps://github.com/acme/web/pull/2");
    expect(remove.danger).toBe(true);
    expect(remove.ask).toBe("Remove all 2 from history? This can't be undone.");
  });

  it("asks before opening more than 15 pages, not 15 or fewer", () => {
    expect(stackActions(urls(15), 15).filter((a) => a.ask).map((a) => a.id)).toEqual(["stackRemove"]);
    const big = stackActions(urls(16), 16);
    expect(big[0].ask).toBe("Open all 16 pages?");
    expect(big[1].ask).toBe("Open all 16 pages in a new window?");
  });

  it("offers Make this a stack and Don't autostack this site on an autostack, not Edit", () => {
    const actions = stackActions(urls(5), 5, "wiki.acme.test");
    expect(actions.map((a) => a.label)).toEqual([
      "Open all 5 pages",
      "Open all in a new window",
      "Copy the 5 URLs",
      "Make this a stack",
      "Don't autostack this site",
      "Remove all 5 from history",
    ]);
    expect(actions[3].stackForm).toEqual({ title: "Make this a stack", name: "wiki.acme.test", pattern: "wiki.acme.test/", match: "prefix" });
  });

  it("names no stack rule for an autostack's row", () => {
    expect(stackRuleIndex("stack:Today|auto:wiki.acme.test", [true, true])).toBeUndefined();
  });

  it("says 'the first' when the stack holds more pages than its row carries", () => {
    const labels = stackActions(urls(200), 450).map((a) => a.label);
    expect(labels).toEqual(["Open the first 200 pages", "Open all in a new window", "Copy the first 200 URLs", "Edit this stack", "Remove the first 200 from history"]);
  });
});

describe("groupActions", () => {
  it("lists the approved actions in order, naming how many tabs Close closes", () => {
    const actions = groupActions("Sprint", 2);
    expect(actions.map((a) => a.label)).toEqual(["Switch to the group", "Move group to a new window", "Rename group…", "Ungroup", "Close group (2 tabs)"]);
    expect(actions[2]).toMatchObject({ kind: "prompt", initialValue: "Sprint" });
    expect(actions[4]).toMatchObject({ danger: true, ask: "Close group (2 tabs)?" });
    expect(actions.filter((a) => a.ask)).toHaveLength(1);
  });

  it("says tab, not tabs, for a group of one", () => {
    expect(groupActions("", 1).at(-1)?.label).toBe("Close group (1 tab)");
  });
});

describe("pickedTabsActions", () => {
  const star: ActionDef = { id: "bulk:favorite", label: "Add 3 to favorites", kind: "run", icon: "star" };
  const tabs = ["https://acme.test/a", "https://acme.test/b", "https://octocat.test/"];

  it("lists the approved actions in order, with the favorites actions before Close", () => {
    const actions = pickedTabsActions({ urls: tabs, elsewhere: 2 }, [star]);
    expect(actions.map((a) => a.label)).toEqual([
      "Move 2 tabs to this window",
      "Move 3 tabs to a new window",
      "Group 3 tabs…",
      "Copy 3 URLs",
      "Add 3 to favorites",
      "Close 3 tabs",
    ]);
    expect(actions[1]).toMatchObject({ id: PICKED_TABS_ACTION.newWindow, kind: "open" });
    expect(actions[2]).toMatchObject({ kind: "prompt", initialValue: "", placeholder: "Group name" });
    expect(actions[3]).toMatchObject({ kind: "copy", text: tabs.join("\n") });
  });

  it("asks before Close without claiming it can't be undone", () => {
    const close = pickedTabsActions({ urls: tabs, elsewhere: 0 }, []).at(-1);
    expect(close).toMatchObject({ id: PICKED_TABS_ACTION.close, danger: true, removesItem: true, ask: "Close 3 tabs?" });
  });

  it("leaves out Move to this window when every tab is in this window", () => {
    const actions = pickedTabsActions({ urls: tabs, elsewhere: 0 }, []);
    expect(actions.some((a) => a.id === PICKED_TABS_ACTION.moveHere)).toBe(false);
    expect(actions[0].label).toBe("Move 3 tabs to a new window");
  });

  it("says tab and URL for one", () => {
    const labels = pickedTabsActions({ urls: [tabs[0]], elsewhere: 1 }, []).map((a) => a.label);
    expect(labels).toEqual(["Move 1 tab to this window", "Move 1 tab to a new window", "Group 1 tab…", "Copy 1 URL", "Close 1 tab"]);
  });
});

describe("pickedBookmarksActions", () => {
  const star: ActionDef = { id: "bulk:favorite", label: "Add 2 to favorites", kind: "run", icon: "star" };
  const folders = [
    { id: "1", path: "Bookmarks bar" },
    { id: "7", path: "Bookmarks bar / Work" },
  ];
  const urls = ["https://acme.test/a", "https://acme.test/b", "https://octocat.test/"];

  it("lists the approved actions in order for bookmarks only", () => {
    const actions = pickedBookmarksActions({ picked: 3, withFolders: false, urls, folders, here: "7" }, [star]);
    expect(actions.map((a) => a.label)).toEqual([
      "Open 3 bookmarks",
      "Open all in a new window",
      "Move 3 bookmarks to a folder…",
      "Copy 3 URLs",
      "Add 2 to favorites",
      "Delete 3 bookmarks",
    ]);
    expect(actions[2]).toMatchObject({ id: PICKED_BOOKMARKS_ACTION.move, kind: "chooseFolder", folders, folderId: "7", placeholder: "Move 3 bookmarks to…", confirmHint: "Move here" });
    expect(actions[3]).toMatchObject({ kind: "copy", text: urls.join("\n") });
    expect(actions.at(-1)).toMatchObject({ id: PICKED_BOOKMARKS_ACTION.remove, danger: true, removesItem: true, ask: "Delete 3 bookmarks? This can't be undone." });
    expect(actions[0].ask).toBeUndefined();
  });

  it("says items once a folder is picked, and counts the bookmarks it opens", () => {
    const many = Array.from({ length: 16 }, (_, i) => `https://acme.test/${i}`);
    const actions = pickedBookmarksActions({ picked: 2, withFolders: true, urls: many, folders }, []);
    expect(actions.map((a) => a.label)).toEqual(["Open 16 bookmarks", "Open all in a new window", "Move 2 items to a folder…", "Copy 16 URLs", "Delete 2 items"]);
    expect(actions[0].ask).toBe("Open all 16 bookmarks?");
    expect(actions[1].ask).toBe("Open all 16 bookmarks in a new window?");
    expect(actions[2].folderId).toBeUndefined();
  });

  it("leaves out Open and Copy when there is no bookmark to open", () => {
    const labels = pickedBookmarksActions({ picked: 1, withFolders: true, urls: [], folders }, []).map((a) => a.label);
    expect(labels).toEqual(["Move 1 item to a folder…", "Delete 1 item"]);
  });
});

describe("folderActions", () => {
  it("lists the approved actions in order, with New bookmark here as the form for this folder", () => {
    const actions = folderActions({ title: "Work", bookmarks: 6, fixed: false }, form);
    expect(actions.map((a) => a.label)).toEqual(["Open all 6 bookmarks", "Open all in a new window", "New bookmark here", "Rename folder…", "Delete folder"]);
    expect(actions[2]).toMatchObject({ kind: "form", form });
    expect(actions[3]).toMatchObject({ kind: "prompt", initialValue: "Work" });
    expect(actions[4]).toMatchObject({ danger: true, ask: "Delete folder? This can't be undone." });
  });

  it("drops \"all\" for a folder with one bookmark", () => {
    const labels = folderActions({ title: "Clients", bookmarks: 1, fixed: false }, form).map((a) => a.label);
    expect(labels.slice(0, 2)).toEqual(["Open the bookmark", "Open in a new window"]);
  });

  it("leaves out Open all for an empty folder, and Rename and Delete for Chrome's own folders", () => {
    expect(folderActions({ title: "Empty", bookmarks: 0, fixed: false }, form).map((a) => a.label)).toEqual(["New bookmark here", "Rename folder…", "Delete folder"]);
    expect(folderActions({ title: "Bookmarks bar", bookmarks: 4, fixed: true }, form).map((a) => a.label)).toEqual(["Open all 4 bookmarks", "Open all in a new window", "New bookmark here"]);
  });

  it("asks before opening more than 15 bookmarks", () => {
    const [open, win] = folderActions({ title: "Work", bookmarks: 40, fixed: false }, form);
    expect(open.ask).toBe("Open all 40 bookmarks?");
    expect(win.ask).toBe("Open all 40 bookmarks in a new window?");
  });
});

describe("questions", () => {
  it("writes the danger question the prototype shows", () => {
    expect(dangerQuestion("Delete folder")).toBe("Delete folder? This can't be undone.");
  });

  it("asks only above 15 pages", () => {
    expect(openAllQuestion(15, false)).toBeUndefined();
    expect(openAllQuestion(16, false)).toBe("Open all 16 pages?");
    expect(openAllQuestion(16, true, "bookmark")).toBe("Open all 16 bookmarks in a new window?");
  });
});

describe("stackRuleIndex", () => {
  it("finds the rule behind a stack id, by day and while searching", () => {
    expect(stackRuleIndex("stack:Today|0:", [true, true])).toBe(0);
    expect(stackRuleIndex("stack:|1:acme/web", [true, true])).toBe(1);
  });

  it("counts only the rules that work, as /history does", () => {
    expect(stackRuleIndex("stack:Today|1:", [true, false, true])).toBe(2);
  });

  it("gives nothing for other ids or rules that are gone", () => {
    expect(stackRuleIndex("group:4", [true])).toBeUndefined();
    expect(stackRuleIndex("stack:Today|3:", [true])).toBeUndefined();
    expect(stackRuleIndex("stack:Today|x:", [true])).toBeUndefined();
  });
});
