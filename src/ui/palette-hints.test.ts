import { describe, expect, it } from "vitest";
import { ALT_LABEL, escStep, HINTS, hintsFor, resultHints, rowKind, STACK_FORM_HINTS, type HintContext } from "./palette-hints";
import type { ResultItem } from "../shared/types";

/**
 * Builds a hint context for the results view, with the given fields
 * changed.
 */
function ctx(change: Partial<HintContext> = {}): HintContext {
  return { kind: "results", confirmHint: "Confirm", sheet: false, keysBack: false, picked: 0, row: "", openMode: "current", actionsKey: "⌘K", stackForm: false, ...change };
}

/**
 * Builds a plain result row for the tests.
 */
function row(change: Partial<ResultItem> = {}): ResultItem {
  return { id: "r", providerId: "p", title: "r", subtitle: "", titleMatches: [], subtitleMatches: [], detailMatches: [], ...change };
}

describe("rowKind", () => {
  const stack = row({ stack: { name: "s", count: 2, items: [] } });

  it("names picks first, then action rows and stacks", () => {
    expect(rowKind(row({ actionId: "a" }), 3, () => false)).toBe("picked:3");
    expect(rowKind(row({ actionId: "a" }), 0, () => false)).toBe("action:");
    expect(rowKind(row({ actionId: "a", enterLabel: "Open form" }), 0, () => false)).toBe("action:Open form");
    expect(rowKind(row({ folder: true, list: true }), 0, () => false)).toBe("list");
    expect(rowKind(row({ noOpen: true }), 0, () => false)).toBe("no-open");
    expect(rowKind(stack, 0, () => false)).toBe("stack");
    expect(rowKind(stack, 0, () => true)).toBe("stack-open");
    const opens = row({ stack: { name: "s", count: 2, items: [], opens: true } });
    expect(rowKind(opens, 0, () => false)).toBe("opens-stack");
    expect(rowKind(opens, 0, () => true)).toBe("opens-stack-open");
    expect(rowKind(row(), 0, () => true)).toBe("");
    expect(rowKind(row({ folder: true }), 0, () => false)).toBe("folder");
    expect(rowKind(row({ folderId: "f" }), 0, () => false)).toBe("goto");
    expect(rowKind(undefined, 0, () => true)).toBe("none");
  });
});

describe("escStep", () => {
  const none = { picked: 0, sheetBack: false, typed: false, inFolder: false };

  it("steps out in one order: picks, the /keys sheet, typed text, folders, close", () => {
    expect(escStep({ picked: 2, sheetBack: true, typed: true, inFolder: true })).toBe("picks");
    expect(escStep({ ...none, sheetBack: true, typed: true, inFolder: true })).toBe("back");
    expect(escStep({ ...none, typed: true, inFolder: true })).toBe("text");
    expect(escStep({ ...none, inFolder: true })).toBe("folder");
    expect(escStep(none)).toBe("close");
  });

  it("clears typed text before closing in every source, not only inside folders", () => {
    expect(escStep({ ...none, typed: true })).toBe("text");
  });
});

describe("hintsFor", () => {
  it("shows the open-mode keys for an ordinary result", () => {
    expect(hintsFor(ctx())).toEqual(resultHints("current", "⌘K"));
  });

  it("shows scroll and back or close on the /keys sheet", () => {
    expect(hintsFor(ctx({ sheet: true, picked: 2, row: "action:" }))).toEqual([["↑↓", "Scroll"], ["esc", "Close"]]);
    expect(hintsFor(ctx({ sheet: true, keysBack: true }))[1]).toEqual(["esc", "Back"]);
  });

  it("counts picked pages", () => {
    expect(hintsFor(ctx({ picked: 2, row: "picked:2" }))).toEqual([["↵", "Open 2"], ["⌘K", "Actions for 2 pages"], ["⇧↑↓ / ⇧→", "Pick more"], ["esc", "Clear selection"]]);
  });

  it("lets ↵ show the actions for picked tabs, named with the source's noun", () => {
    expect(hintsFor(ctx({ picked: 3, row: "picked:3", pickNoun: "tab", picksToActions: true, enterLabel: "Switch to tab" }))).toEqual([
      ["↵ / ⌘K", "Actions for 3 tabs"],
      ["⇧↑↓ / ⇧→", "Pick more"],
      ["esc", "Clear selection"],
    ]);
    expect(hintsFor(ctx({ picked: 1, row: "picked:1", pickNoun: "tab", picksToActions: true }))[0]).toEqual(["↵ / ⌘K", "Actions for 1 tab"]);
    expect(hintsFor(ctx({ picked: 3, row: "picked:3", pickNoun: "bookmark", picksToActions: true }))[0]).toEqual(["↵ / ⌘K", "Actions for 3 bookmarks"]);
    expect(hintsFor(ctx({ picked: 2, row: "picked:2", pickNoun: "item", picksToActions: true }))[0]).toEqual(["↵ / ⌘K", "Actions for 2 items"]);
  });

  it("names what ↵ does on action rows and stacks", () => {
    expect(hintsFor(ctx({ row: "action:" }))).toEqual([["↵", "Open"], ["esc", "Close"]]);
    expect(hintsFor(ctx({ row: "action:Open form" }))).toEqual([["↵", "Open form"], ["esc", "Close"]]);
    expect(hintsFor(ctx({ row: "action:Run" }))).toEqual([["↵", "Run"], ["esc", "Close"]]);
    expect(hintsFor(ctx({ row: "stack" }))).toEqual([["↵", "Expand stack"], [`${ALT_LABEL}→`, "Open all"], ["⌘K", "Actions"], ["esc", "Close"]]);
    expect(hintsFor(ctx({ row: "stack-open" }))).toEqual([["↵", "Fold stack"], [`${ALT_LABEL}←`, "Fold all"], ["⌘K", "Actions"], ["esc", "Close"]]);
    expect(hintsFor(ctx({ row: "opens-stack", enterLabel: "Switch to tab" }))).toEqual([["↵", "Switch to tab"], ["→", "Show all"], ["⌘K", "Actions"], ["esc", "Close"]]);
    expect(hintsFor(ctx({ row: "opens-stack-open" }))).toEqual([["↵", "Open"], ["←", "Hide all"], ["⌘K", "Actions"], ["esc", "Close"]]);
  });

  it("shows ⌘K Actions on stacks, tab groups and folders, but not on lists such as Favorites", () => {
    for (const row of ["stack", "stack-open", "folder"]) expect(hintsFor(ctx({ row })).some(([k]) => k === "⌘K")).toBe(true);
    expect(hintsFor(ctx({ row: "list" })).some(([k]) => k === "⌘K")).toBe(false);
  });

  it("opens bookmark folders and goes to a bookmark's folder with ⌥→", () => {
    expect(hintsFor(ctx({ row: "folder" }))).toEqual([["↵ / →", "Open folder"], ["⌘K", "Actions"], ["esc", "Close"]]);
    const goto = hintsFor(ctx({ row: "goto" }));
    expect(goto.slice(-2)).toEqual([[`${ALT_LABEL}→`, "Go to its folder"], ["esc", "Close"]]);
    expect(goto.slice(0, 4)).toEqual(resultHints("current", "⌘K").slice(0, 4));
  });

  it("names a GitHub org row's own keys: show repos, open on GitHub, more pages", () => {
    const folderKeys = { enterLabel: "Show repos", openLabel: "Open on GitHub", actionsLabel: "More pages" };
    expect(rowKind(row({ folder: true, folderKeys }), 0, () => false)).toBe("folder:Show repos|Open on GitHub|More pages");
    expect(hintsFor(ctx({ row: "folder:Show repos|Open on GitHub|More pages", folderKeys }))).toEqual([
      ["↵ / →", "Show repos"],
      [expect.stringMatching(/↵$/), "Open on GitHub"],
      ["⌘K", "More pages"],
      ["esc", "Close"],
    ]);
    expect(hintsFor(ctx({ folderUp: "all repos", folderTop: "all repos" })).at(-1)).toEqual(["⌫ / esc", "Up to all repos"]);
  });

  it("only says what esc does when no row is selected, such as while an org loads", () => {
    expect(rowKind(undefined, 0, () => false)).toBe("none");
    expect(hintsFor(ctx({ row: "none", folderUp: "all repos", folderTop: "all repos" }))).toEqual([["⌫ / esc", "Up to all repos"]]);
    expect(hintsFor(ctx({ row: "none", typed: true }))).toEqual([["esc", "Clear"]]);
  });

  it("says what esc does next inside a bookmark folder: clear, or go up to the top", () => {
    expect(hintsFor(ctx({ folderUp: "Work", folderTop: "Work" })).at(-1)).toEqual(["⌫ / esc", "Up to Work"]);
    expect(hintsFor(ctx({ folderUp: "all bookmarks", folderTop: "all bookmarks", typed: true })).at(-1)).toEqual(["esc", "Clear"]);
    expect(hintsFor(ctx({ folderUp: "Team", folderTop: "all bookmarks" })).slice(-2)).toEqual([["⌫", "Up to Team"], ["esc", "Up to all bookmarks"]]);
    expect(hintsFor(ctx({ row: "folder", folderUp: "all bookmarks", folderTop: "all bookmarks" }))).toEqual([["↵ / →", "Open folder"], ["⌘K", "Actions"], ["⌫ / esc", "Up to all bookmarks"]]);
  });

  it("says esc clears what was typed in every kind of row, and closes with nothing typed", () => {
    expect(hintsFor(ctx({ typed: true })).at(-1)).toEqual(["esc", "Clear"]);
    expect(hintsFor(ctx({ typed: true, row: "stack" })).at(-1)).toEqual(["esc", "Clear"]);
    expect(hintsFor(ctx({ typed: true, row: "action:" })).at(-1)).toEqual(["esc", "Clear"]);
    expect(hintsFor(ctx({ typed: true, enterLabel: "Switch to tab" })).at(-1)).toEqual(["esc", "Clear"]);
    expect(hintsFor(ctx({ enterLabel: "Switch to tab" })).at(-1)).toEqual(["esc", "Close"]);
    expect(hintsFor(ctx({ sheet: true, typed: true })).at(-1)).toEqual(["esc", "Clear"]);
    expect(hintsFor(ctx({ sheet: true, typed: true, keysBack: true })).at(-1)).toEqual(["esc", "Back"]);
  });

  it("opens a list such as Favorites, and offers ⌥↑ ⌥↓ inside All favorites only with nothing typed", () => {
    expect(hintsFor(ctx({ row: "list" }))).toEqual([["↵ / →", "Open"], ["esc", "Close"]]);
    const inside = hintsFor(ctx({ reorder: true, folderUp: "all bookmarks", folderTop: "all bookmarks" }));
    expect(inside.slice(-2)).toEqual([[`${ALT_LABEL}↑ ${ALT_LABEL}↓`, "Move"], ["⌫ / esc", "Up to all bookmarks"]]);
    expect(hintsFor(ctx({ reorder: true, typed: true })).some(([, label]) => label === "Move")).toBe(false);
  });

  it("shows no open keys on a row with nothing to open", () => {
    expect(hintsFor(ctx({ row: "no-open" }))).toEqual([["⌘K", "Actions"], ["esc", "Close"]]);
  });

  it("leaves ⌘K out on rows without actions", () => {
    expect(hintsFor(ctx({ enterLabel: "Open settings", noActions: true }))).toEqual([["↵", "Open settings"], ["esc", "Close"]]);
    expect(hintsFor(ctx({ noActions: true })).some(([k]) => k === "⌘K")).toBe(false);
    expect(hintsFor(ctx({ noActions: true }))).toEqual([...resultHints("current", "⌘K").slice(0, 3), ["esc", "Close"]]);
  });

  it("uses the source's own ↵ label", () => {
    expect(hintsFor(ctx({ enterLabel: "Switch to tab" }))).toEqual([["↵", "Switch to tab"], ["⌘K", "Actions"], ["esc", "Close"]]);
  });

  it("names ↵ in a pick list", () => {
    expect(hintsFor(ctx({ kind: "pick", confirmHint: "Move here" }))).toEqual([["↑↓", "Move"], ["↵", "Move here"], ["esc", "Back to the form"]]);
    expect(hintsFor(ctx({ kind: "pick", confirmHint: "Move here", pickBack: "Back" }))).toEqual([["↑↓", "Move"], ["↵", "Move here"], ["esc", "Back"]]);
  });

  it("takes a form's own hints, then the stack form's, then the default", () => {
    const own: [string, string][] = [["esc", "Back"]];
    expect(hintsFor(ctx({ kind: "form", formHints: own, stackForm: true }))).toBe(own);
    expect(hintsFor(ctx({ kind: "form", stackForm: true }))).toBe(STACK_FORM_HINTS);
    expect(hintsFor(ctx({ kind: "form" }))).toBe(HINTS.form);
    expect(hintsFor(ctx({ kind: "commands", picked: 2 }))).toBe(HINTS.commands);
  });
});
