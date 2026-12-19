import { describe, expect, it } from "vitest";
import { dangerQuestion, folderActions, groupActions, openAllQuestion, stackActions, stackRuleIndex } from "./container-actions";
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
    expect(actions[4]).toMatchObject({ danger: true, ask: "Close group (2 tabs)? This can't be undone." });
    expect(actions.filter((a) => a.ask)).toHaveLength(1);
  });

  it("says tab, not tabs, for a group of one", () => {
    expect(groupActions("", 1).at(-1)?.label).toBe("Close group (1 tab)");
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
