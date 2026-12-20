import { PICKED_BOOKMARKS_ACTION, pickedBookmarksActions, pickedBookmarksNoun } from "../../shared/container-actions";
import { quantity } from "../../shared/text";
import type { ActionDef, FolderChoice, OpenContext, ResultItem } from "../../shared/types";
import { loadFavoriteBulkActions } from "../favorites";
import { openBookmarkUrls } from "../open";
import type { BookmarkEntry, BookmarkIndex, FolderNode } from "./bookmark-tree";
import { unknownAction } from "./rows";

export interface ResolvedPicks {
  bookmarks: BookmarkEntry[];
  folders: FolderNode[];
  opens: BookmarkEntry[];
}

/**
 * Looks up the rows picked in a bookmark search in the bookmark index, in
 * the order they were picked: the bookmarks and the folders that still
 * exist, and the bookmarks Open and Copy act on, which are the picked
 * bookmarks and then every bookmark inside a picked folder (at any depth,
 * in the folder's order), each once.
 */
export function resolvePicks(index: BookmarkIndex, items: ResultItem[]): ResolvedPicks {
  const bookmarks: BookmarkEntry[] = [];
  const folders: FolderNode[] = [];
  for (const item of items) {
    const folder = item.folder ? index.folders.get(item.id) : undefined;
    const entry = item.folder ? undefined : index.byId.get(item.id);
    if (folder) folders.push(folder);
    else if (entry) bookmarks.push(entry);
  }
  const seen = new Set<string>();
  const opens: BookmarkEntry[] = [];
  /**
   * Adds a bookmark to the ones to open unless it is there already.
   */
  const add = (entry: BookmarkEntry): void => {
    if (seen.has(entry.id)) return;
    seen.add(entry.id);
    opens.push(entry);
  };
  bookmarks.forEach(add);
  for (const folder of folders) for (const entry of index.entries) if (entry.folderIds.includes(folder.id)) add(entry);
  return { bookmarks, folders, opens };
}

/**
 * Finds the folder every picked bookmark and folder sits right in, which
 * the move list marks as where they are now, or undefined when they lie
 * in different folders.
 */
export function folderHolding(picks: ResolvedPicks): string | undefined {
  const parents = new Set([...picks.bookmarks.map((b) => b.parentId), ...picks.folders.map((f) => f.ancestors.at(-1) ?? "")]);
  const [only] = parents;
  return parents.size === 1 && only ? only : undefined;
}

/**
 * Tells why the picked folders cannot be moved to a target folder, when
 * the target is one of them or lies inside one of them, or undefined when
 * the move is fine.
 */
export function moveRefusal(index: BookmarkIndex, folders: FolderNode[], targetId: string): string | undefined {
  const target = index.folders.get(targetId);
  for (const folder of folders) {
    const name = folder.title || "Untitled folder";
    if (folder.id === targetId) return `Can't move “${name}” into itself`;
    if (target?.ancestors.includes(folder.id)) return `Can't move “${name}” into a folder inside it`;
  }
  return undefined;
}

/**
 * Lists the ⌘K actions for the rows picked in a bookmark search (see
 * pickedBookmarksActions), counting only the bookmarks and folders that
 * still exist. folders is every folder a move can go to, as the bookmark
 * form lists them. The favorites actions count the picked bookmarks and
 * say just the number, as in "Add 3 to favorites".
 */
export async function pickedBookmarkActions(index: BookmarkIndex, items: ResultItem[], folders: FolderChoice[]): Promise<ActionDef[]> {
  const picks = resolvePicks(index, items);
  const count = picks.bookmarks.length + picks.folders.length;
  if (count === 0) return [];
  const ids = new Set(picks.bookmarks.map((b) => b.id));
  const favorites = await loadFavoriteBulkActions(
    items.filter((i) => !i.folder && ids.has(i.id)),
    null,
  );
  const here = folderHolding(picks);
  return pickedBookmarksActions(
    { picked: count, withFolders: picks.folders.length > 0, urls: picks.opens.map((e) => e.url), folders, ...(here ? { here } : {}) },
    favorites,
  );
}

/**
 * Moves the picked bookmarks and folders into the folder chosen (targetId),
 * leaving out those already right in it, after refusing to move a folder
 * into itself or a folder inside it. Returns the confirmation to show.
 */
async function movePicks(index: BookmarkIndex, picks: ResolvedPicks, targetId: string | undefined): Promise<string> {
  const target = targetId ? index.folders.get(targetId) : undefined;
  if (!target || !targetId) throw new Error("That folder is gone.");
  const refusal = moveRefusal(index, picks.folders, targetId);
  if (refusal) throw new Error(refusal);
  const moving = [
    ...picks.folders.filter((f) => f.ancestors.at(-1) !== targetId).map((f) => f.id),
    ...picks.bookmarks.filter((b) => b.parentId !== targetId).map((b) => b.id),
  ];
  for (const id of moving) await chrome.bookmarks.move(id, { parentId: targetId });
  const what = quantity(picks.bookmarks.length + picks.folders.length, pickedBookmarksNoun(picks.folders.length > 0));
  const name = target.title || "Untitled folder";
  return moving.length ? `Moved ${what} to ${name}` : `Already in ${name}`;
}

/**
 * Deletes the picked folders, with everything in them, and the picked
 * bookmarks. A bookmark that went with a picked folder is skipped. Returns
 * the confirmation to show.
 */
async function deletePicks(picks: ResolvedPicks): Promise<string> {
  for (const folder of picks.folders) await chrome.bookmarks.removeTree(folder.id).catch(() => undefined);
  for (const bookmark of picks.bookmarks) await chrome.bookmarks.remove(bookmark.id).catch(() => undefined);
  return `Deleted ${quantity(picks.bookmarks.length + picks.folders.length, pickedBookmarksNoun(picks.folders.length > 0))}`;
}

/**
 * Runs a ⌘K action on the rows picked in a bookmark search: opens their
 * bookmarks (those in picked folders too) in new tabs or a new window,
 * moves them to the folder whose id was chosen (value), or deletes them.
 * Bookmarks and folders deleted meanwhile are skipped. Returns the
 * confirmation to show; the caller drops the cached index after a change.
 */
export async function runPickedBookmarkAction(
  index: BookmarkIndex,
  items: ResultItem[],
  actionId: string,
  value: string | undefined,
  ctx: OpenContext,
): Promise<string | void> {
  const picks = resolvePicks(index, items);
  if (picks.bookmarks.length + picks.folders.length === 0) throw new Error("These bookmarks are gone.");
  if (actionId === PICKED_BOOKMARKS_ACTION.openAll || actionId === PICKED_BOOKMARKS_ACTION.openAllWindow) {
    return openBookmarkUrls(
      picks.opens.map((e) => e.url),
      actionId === PICKED_BOOKMARKS_ACTION.openAll ? "newTab" : "newWindow",
      ctx,
    );
  }
  if (actionId === PICKED_BOOKMARKS_ACTION.move) return movePicks(index, picks, value);
  if (actionId === PICKED_BOOKMARKS_ACTION.remove) return deletePicks(picks);
  throw unknownAction(actionId);
}
