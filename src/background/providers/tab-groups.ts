import { GROUP_ACTION, groupActions } from "../../shared/container-actions";
import { quantity } from "../../shared/text";
import type { ActionDef, ResultItem } from "../../shared/types";
import { dropIncognito } from "../incognito";
import { unknownAction } from "./rows";

const GROUP_ID_PREFIX = "group:";

/**
 * Gives the Chrome tab group a /tabs group row stands for, or undefined
 * for any other row.
 */
export function groupIdOf(item: ResultItem): number | undefined {
  if (!item.stack || !item.id.startsWith(GROUP_ID_PREFIX)) return undefined;
  const id = Number(item.id.slice(GROUP_ID_PREFIX.length));
  return Number.isInteger(id) && id >= 0 ? id : undefined;
}

/**
 * Reads a tab group and its tabs in tab-bar order, or throws when the
 * group was closed or ungrouped meanwhile. Incognito tabs are left out.
 */
async function loadGroup(groupId: number): Promise<{ group: chrome.tabGroups.TabGroup; tabs: chrome.tabs.Tab[] }> {
  const group = await chrome.tabGroups.get(groupId).catch(() => null);
  const tabs = group ? dropIncognito(await chrome.tabs.query({ groupId })).sort((a, b) => a.index - b.index) : [];
  if (!group || tabs.length === 0) throw new Error("This tab group is gone.");
  return { group, tabs };
}

/**
 * Gives the ids of tabs, leaving out any without one, or throws when none
 * has an id.
 */
function tabIds(tabs: chrome.tabs.Tab[]): [number, ...number[]] {
  const ids = tabs.map((t) => t.id).filter((id): id is number => id != null);
  if (ids.length === 0) throw new Error("This tab group is gone.");
  return ids as [number, ...number[]];
}

/**
 * Names a group in a confirmation, such as “Sprint”, or "the group" when
 * it has no name.
 */
function groupName(group: chrome.tabGroups.TabGroup): string {
  return group.title ? `“${group.title}”` : "the group";
}

/**
 * Lists the ⌘K actions of a tab group row, counting every tab in the
 * group, also those a search left out; none when the group is gone.
 */
export async function tabGroupActions(groupId: number): Promise<ActionDef[]> {
  const found = await loadGroup(groupId).catch(() => null);
  return found ? groupActions(found.group.title ?? "", found.tabs.length) : [];
}

/**
 * Moves a whole tab group into a new window, keeping it a group, and
 * brings that window to the front. Chrome opens a window with a blank
 * tab, which is closed once the group is in.
 */
async function moveToNewWindow(groupId: number): Promise<void> {
  const win = await chrome.windows.create({ focused: true });
  if (win?.id == null) throw new Error("Chrome could not open a new window.");
  const blank = win.tabs?.[0]?.id;
  await chrome.tabGroups.move(groupId, { windowId: win.id, index: -1 });
  if (blank != null) await chrome.tabs.remove(blank);
}

/**
 * Runs an action from a tab group's ⌘K menu: switch to the group (to its
 * active tab, or else its first, unfolding it in the tab bar), move it to
 * a new window, rename it, ungroup its tabs or close them all. Returns the
 * confirmation to show, if any.
 */
export async function runTabGroupAction(groupId: number, actionId: string, value: string | undefined): Promise<string | void> {
  const { group, tabs } = await loadGroup(groupId);
  const ids = tabIds(tabs);
  if (actionId === GROUP_ACTION.switchTo) {
    const target = tabs.find((t) => t.active) ?? tabs[0];
    if (group.collapsed) await chrome.tabGroups.update(groupId, { collapsed: false });
    if (target.id != null) await chrome.tabs.update(target.id, { active: true });
    await chrome.windows.update(group.windowId, { focused: true });
    return;
  }
  if (actionId === GROUP_ACTION.newWindow) return moveToNewWindow(groupId);
  if (actionId === GROUP_ACTION.rename) {
    const title = (value ?? "").trim();
    await chrome.tabGroups.update(groupId, { title });
    return title ? `Renamed the group to “${title}”` : "The group has no name now";
  }
  if (actionId === GROUP_ACTION.ungroup) {
    await chrome.tabs.ungroup(ids);
    return `Ungrouped ${groupName(group)}: ${quantity(ids.length, "tab")}`;
  }
  if (actionId === GROUP_ACTION.close) {
    await chrome.tabs.remove(ids);
    return `Closed ${groupName(group)}: ${quantity(ids.length, "tab")}`;
  }
  throw unknownAction(actionId);
}
