import { quantity } from "./text";
import type { ActionDef, BookmarkFormSpec, FolderChoice } from "./types";

export const OPEN_ALL_ASK_ABOVE = 15;
export const STACK_SETTING_PREFIX = "stack-";

export const STACK_ACTION = {
  openAll: "stackOpenAll",
  openAllWindow: "stackOpenAllWindow",
  copy: "stackCopy",
  edit: "stackEdit",
  makeStack: "stackMake",
  skipSite: "stackSkipSite",
  remove: "stackRemove",
} as const;

export const GROUP_ACTION = {
  switchTo: "groupSwitch",
  newWindow: "groupNewWindow",
  rename: "groupRename",
  ungroup: "groupUngroup",
  close: "groupClose",
} as const;

export const PICKED_TABS_ACTION = {
  moveHere: "tabsMoveHere",
  newWindow: "tabsNewWindow",
  group: "tabsGroup",
  copy: "tabsCopy",
  close: "tabsClose",
} as const;

export const PICKED_BOOKMARKS_ACTION = {
  openAll: "bookmarksOpen",
  openAllWindow: "bookmarksOpenWindow",
  move: "bookmarksMove",
  copy: "bookmarksCopy",
  remove: "bookmarksDelete",
} as const;

export interface PickedBookmarks {
  picked: number;
  withFolders: boolean;
  urls: string[];
  folders: FolderChoice[];
  here?: string;
}

export const FOLDER_ACTION = {
  openAll: "folderOpenAll",
  openAllWindow: "folderOpenAllWindow",
  add: "add",
  rename: "folderRename",
  remove: "folderDelete",
} as const;

/**
 * Writes the question a destructive action asks inside the ⌘K menu before
 * it runs, such as "Delete folder? This can't be undone.". Pass final as
 * false for an action Chrome can reverse, such as closing a tab group
 * (⇧⌘T reopens it), so the question does not claim it is permanent.
 */
export function dangerQuestion(label: string, final = true): string {
  return final ? `${label}? This can't be undone.` : `${label}?`;
}

/**
 * Gives the question an Open all action asks first when it would open more
 * than 15 pages, such as "Open all 20 bookmarks in a new window?", naming
 * what it opens (pages or bookmarks), or nothing when it opens few enough
 * to just do it.
 */
export function openAllQuestion(count: number, newWindow: boolean, noun = "page"): string | undefined {
  if (count <= OPEN_ALL_ASK_ABOVE) return undefined;
  const what = quantity(count, noun);
  return newWindow ? `Open all ${what} in a new window?` : `Open all ${what}?`;
}

/**
 * Builds the two Open all actions of a container: in new tabs, labelled
 * with what it opens (such as "Open all 3 pages"), and in a new window
 * ("Open in a new window" when it holds just one, without "all"). Each
 * asks first when it opens more than 15 pages, naming them with noun.
 */
function openAllActions(ids: { openAll: string; openAllWindow: string }, label: string, count: number, noun: string): ActionDef[] {
  const ask = (newWindow: boolean): Pick<ActionDef, "ask"> => {
    const question = openAllQuestion(count, newWindow, noun);
    return question ? { ask: question } : {};
  };
  return [
    { id: ids.openAll, label, kind: "open", icon: "open", ...ask(false) },
    { id: ids.openAllWindow, label: count === 1 ? "Open in a new window" : "Open all in a new window", kind: "open", icon: "window", ...ask(true) },
  ];
}

/**
 * Lists the ⌘K actions of a /history stack, in the approved order: Open
 * all, Open all in a new window, Copy the URLs, Edit this stack and Remove
 * all from history (which asks first). listed is how many of its pages the
 * stack row carries (at most 200) and count how many it holds; when it
 * holds more than it carries, the labels say "the first" so they stay
 * true. urls are the listed pages' addresses, for copying.
 *
 * An autostack (pass its site as autoHost, such as "docs.acme.test") has
 * no rule to edit, so in place of Edit this stack it offers Make this a
 * stack, the Create stack form filled in with the site, and Don't
 * autostack this site.
 */
export function stackActions(urls: string[], count: number, autoHost?: string): ActionDef[] {
  const n = urls.length;
  const all = n >= count;
  const remove = n === 1 ? "Remove from history" : all ? `Remove all ${n} from history` : `Remove the first ${n} from history`;
  const own: ActionDef[] = autoHost
    ? [
        {
          id: STACK_ACTION.makeStack,
          label: "Make this a stack",
          kind: "form",
          icon: "stack",
          stackForm: { title: "Make this a stack", name: autoHost, pattern: `${autoHost}/`, match: "prefix" },
        },
        { id: STACK_ACTION.skipSite, label: "Don't autostack this site", kind: "run", busyLabel: "Saving…", removesItem: true, icon: "hide" },
      ]
    : [{ id: STACK_ACTION.edit, label: "Edit this stack", kind: "open", icon: "stack" }];
  return [
    ...openAllActions(STACK_ACTION, n === 1 ? "Open the page" : all ? `Open all ${quantity(n, "page")}` : `Open the first ${n} pages`, n, "page"),
    { id: STACK_ACTION.copy, label: n === 1 ? "Copy the URL" : all ? `Copy the ${n} URLs` : `Copy the first ${n} URLs`, kind: "copy", text: urls.join("\n"), icon: "copy" },
    ...own,
    { id: STACK_ACTION.remove, label: remove, kind: "run", busyLabel: "Removing…", danger: true, removesItem: true, icon: "trash", ask: dangerQuestion(remove) },
  ];
}

/**
 * Lists the ⌘K actions of a Chrome tab group in /tabs, in the approved
 * order: Switch to the group, Move group to a new window, Rename group…
 * (the palette's text prompt, holding the group's name), Ungroup and Close
 * group, which names how many tabs it closes and asks first.
 */
export function groupActions(name: string, tabs: number): ActionDef[] {
  const close = `Close group (${quantity(tabs, "tab")})`;
  return [
    { id: GROUP_ACTION.switchTo, label: "Switch to the group", kind: "open", icon: "open" },
    { id: GROUP_ACTION.newWindow, label: "Move group to a new window", kind: "open", icon: "window" },
    { id: GROUP_ACTION.rename, label: "Rename group…", kind: "prompt", initialValue: name, placeholder: "Group name", icon: "edit" },
    { id: GROUP_ACTION.ungroup, label: "Ungroup", kind: "run", busyLabel: "Ungrouping…", removesItem: true, icon: "ungroup" },
    { id: GROUP_ACTION.close, label: close, kind: "run", busyLabel: "Closing…", danger: true, removesItem: true, icon: "close", ask: dangerQuestion(close, false) },
  ];
}

/**
 * Lists the ⌘K actions for several tabs picked in /tabs, in the approved
 * order: Move them to this window (only those in other windows, and only
 * when there are any), Move them to a new window, Group them… (the
 * palette's text prompt, asking for the group's name), Copy their URLs
 * (one per line), the favorites actions the caller built (see
 * favoriteBulkActions), and Close them, which asks first without saying
 * it can't be undone, since Chrome reopens closed tabs.
 */
export function pickedTabsActions(picked: { urls: string[]; elsewhere: number }, favorites: ActionDef[]): ActionDef[] {
  const tabs = quantity(picked.urls.length, "tab");
  const close = `Close ${tabs}`;
  const moveHere: ActionDef[] =
    picked.elsewhere > 0
      ? [{ id: PICKED_TABS_ACTION.moveHere, label: `Move ${quantity(picked.elsewhere, "tab")} to this window`, kind: "run", busyLabel: "Moving…", icon: "move" }]
      : [];
  return [
    ...moveHere,
    { id: PICKED_TABS_ACTION.newWindow, label: `Move ${tabs} to a new window`, kind: "open", icon: "window" },
    { id: PICKED_TABS_ACTION.group, label: `Group ${tabs}…`, kind: "prompt", initialValue: "", placeholder: "Group name", icon: "group" },
    { id: PICKED_TABS_ACTION.copy, label: `Copy ${quantity(picked.urls.length, "URL")}`, kind: "copy", text: picked.urls.join("\n"), icon: "copy" },
    ...favorites,
    { id: PICKED_TABS_ACTION.close, label: close, kind: "run", busyLabel: "Closing…", danger: true, removesItem: true, icon: "close", ask: dangerQuestion(close, false) },
  ];
}

/**
 * Names what is picked in a bookmark search: "bookmark", or "item" once a
 * folder is among the picks.
 */
export function pickedBookmarksNoun(withFolders: boolean): string {
  return withFolders ? "item" : "bookmark";
}

/**
 * Lists the ⌘K actions for several rows picked in a bookmark search, in
 * the approved order: Open the bookmarks (those in picked folders too, at
 * any depth) in new tabs or a new window, each asking first above 15;
 * Move the picked rows to a folder… (a list of every folder, with the one
 * they are all in now marked); Copy the bookmarks' URLs (one per line);
 * the favorites actions the caller built (see favoriteBulkActions); and
 * Delete the picked rows, which asks first and says it can't be undone.
 * The counts say "bookmarks", or "items" when a folder is picked. With no
 * bookmark to open, Open and Copy are left out.
 */
export function pickedBookmarksActions(picked: PickedBookmarks, favorites: ActionDef[]): ActionDef[] {
  const what = quantity(picked.picked, pickedBookmarksNoun(picked.withFolders));
  const n = picked.urls.length;
  const remove = `Delete ${what}`;
  const open = n > 0 ? openAllActions(PICKED_BOOKMARKS_ACTION, `Open ${quantity(n, "bookmark")}`, n, "bookmark") : [];
  const copy: ActionDef[] = n > 0 ? [{ id: PICKED_BOOKMARKS_ACTION.copy, label: `Copy ${quantity(n, "URL")}`, kind: "copy", text: picked.urls.join("\n"), icon: "copy" }] : [];
  return [
    ...open,
    {
      id: PICKED_BOOKMARKS_ACTION.move,
      label: `Move ${what} to a folder…`,
      kind: "chooseFolder",
      folders: picked.folders,
      ...(picked.here ? { folderId: picked.here } : {}),
      placeholder: `Move ${what} to…`,
      confirmLabel: "Move to",
      confirmHint: "Move here",
      busyLabel: "Moving…",
      icon: "folderMove",
    },
    ...copy,
    ...favorites,
    { id: PICKED_BOOKMARKS_ACTION.remove, label: remove, kind: "run", busyLabel: "Deleting…", danger: true, removesItem: true, icon: "trash", ask: dangerQuestion(remove) },
  ];
}

/**
 * Lists the ⌘K actions of a bookmark folder, in the approved order: Open
 * all its bookmarks (at any depth, as many as its row says) in new tabs or
 * a new window, New bookmark here (the bookmark form with this folder
 * chosen), Rename folder… (the palette's text prompt) and Delete folder,
 * which asks first. An empty folder has no Open all actions, and the
 * folders Chrome keeps itself (Bookmarks bar, Other bookmarks, Mobile
 * bookmarks) cannot be renamed or deleted, so they have neither.
 */
export function folderActions(folder: { title: string; bookmarks: number; fixed: boolean }, form: BookmarkFormSpec): ActionDef[] {
  const n = folder.bookmarks;
  const open = n > 0 ? openAllActions(FOLDER_ACTION, n === 1 ? "Open the bookmark" : `Open all ${quantity(n, "bookmark")}`, n, "bookmark") : [];
  const own: ActionDef[] = folder.fixed
    ? []
    : [
        { id: FOLDER_ACTION.rename, label: "Rename folder…", kind: "prompt", initialValue: folder.title, placeholder: "Folder name", icon: "edit" },
        { id: FOLDER_ACTION.remove, label: "Delete folder", kind: "run", busyLabel: "Deleting…", danger: true, removesItem: true, icon: "trash", ask: dangerQuestion("Delete folder") },
      ];
  return [...open, { id: FOLDER_ACTION.add, label: "New bookmark here", kind: "form", form, icon: "bookmarkAdd" }, ...own];
}

/**
 * Finds which of your stack rules made a /history stack, from the stack
 * row's id ("stack:<day>|<rule>:<part>"), as its place in historyStacks.
 * The rule number in the id counts only the rules that work (whose
 * pattern compiles), so usable tells which rules those are. Returns
 * undefined when the id names no rule.
 */
export function stackRuleIndex(stackId: string, usable: boolean[]): number | undefined {
  if (!stackId.startsWith("stack:")) return undefined;
  const key = stackId.slice(stackId.lastIndexOf("|") + 1);
  const nth = Number(key.slice(0, key.indexOf(":")));
  if (!Number.isInteger(nth) || nth < 0 || key.indexOf(":") < 1) return undefined;
  let seen = -1;
  for (let i = 0; i < usable.length; i++) {
    if (usable[i]) seen++;
    if (seen === nth) return i;
  }
  return undefined;
}
