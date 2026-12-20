import type { BookmarkFormSpec, BookmarkFormValue, FolderChoice } from "../shared/types";
import { hasNeverOpenedScheme } from "../shared/link-rules";

const LAST_FOLDER_KEY = "lastBookmarkFolder";

type Node = chrome.bookmarks.BookmarkTreeNode;

/**
 * Lists every bookmark folder in tree order with its full path ("Bookmarks
 * bar / Projects / Styx"), for the form's folder picker. The untitled root
 * is left out, since nothing can be saved directly in it.
 */
export function folderChoices(tree: Node[]): FolderChoice[] {
  const out: FolderChoice[] = [];
  /**
   * Adds each titled folder below the given path, then its subfolders.
   */
  const walk = (nodes: Node[], path: string[]): void => {
    for (const node of nodes) {
      if (node.url) continue;
      const here = node.title ? [...path, node.title] : path;
      if (node.title) out.push({ id: node.id, path: here.join(" / ") });
      if (node.children) walk(node.children, here);
    }
  };
  walk(tree, []);
  return out;
}

/**
 * Finds the bookmarks bar's folder id, by Chrome's folder type where it
 * reports one and by its usual id otherwise.
 */
export function barFolderId(tree: Node[]): string {
  const top = tree[0]?.children ?? [];
  return (top.find((n) => n.folderType === "bookmarks-bar") ?? top.find((n) => n.id === "1") ?? top[0])?.id ?? "1";
}

/**
 * Refuses a bookmark URL that is a javascript: or data: link, checked both
 * as typed and as it will be saved, so the bookmark form can never store a
 * script or inline document that a bookmark open would run.
 */
export function refuseNeverOpenedUrl(typed: string, saved: string): void {
  if (hasNeverOpenedScheme(typed) || hasNeverOpenedScheme(saved)) throw new Error("Bookmarks can't be javascript: or data: links");
}

/**
 * Reads the form's values as sent from the palette, trimming the name,
 * URL and the name of a new folder to create in folderId, and refuses
 * anything that is not a complete form.
 */
export function parseFormValue(raw: string | undefined): BookmarkFormValue {
  let value: Partial<BookmarkFormValue> = {};
  try {
    value = JSON.parse(raw ?? "") as Partial<BookmarkFormValue>;
  } catch {
    throw new Error("The bookmark form could not be read");
  }
  if (typeof value.url !== "string" || typeof value.folderId !== "string") throw new Error("The bookmark form could not be read");
  if (!value.folderId) throw new Error("Choose a folder");
  const newFolder = typeof value.newFolder === "string" ? value.newFolder.trim() : "";
  return { name: typeof value.name === "string" ? value.name.trim() : "", url: value.url.trim(), folderId: value.folderId, ...(newFolder ? { newFolder } : {}) };
}

/**
 * Gives the folder the form's bookmark goes in: folderId, or, when the
 * form asks for a new folder, a folder of that name inside folderId,
 * created now unless one of that name (in any letter case) is already
 * there.
 */
export async function formFolderId(form: BookmarkFormValue): Promise<string> {
  if (!form.newFolder) return form.folderId;
  const name = form.newFolder;
  const children = await chrome.bookmarks.getChildren(form.folderId);
  const existing = children.find((c) => !c.url && c.title.toLowerCase() === name.toLowerCase());
  if (existing) return existing.id;
  const folder = await chrome.bookmarks.create({ parentId: form.folderId, title: name });
  return folder.id;
}

/**
 * Picks the folder a new bookmark starts in: the given preferred folder
 * (a folder command's own), else the folder last saved to through the
 * palette, else the bookmarks bar. Folders that no longer exist are
 * skipped.
 */
export async function defaultFolderId(tree: Node[], preferred?: string): Promise<string> {
  const known = new Set(folderChoices(tree).map((f) => f.id));
  if (preferred && known.has(preferred)) return preferred;
  const last = (await chrome.storage.local.get(LAST_FOLDER_KEY))[LAST_FOLDER_KEY];
  if (typeof last === "string" && known.has(last)) return last;
  return barFolderId(tree);
}

/**
 * Remembers the folder a bookmark was just saved to, so the next new
 * bookmark starts there.
 */
export async function rememberFolder(folderId: string): Promise<void> {
  await chrome.storage.local.set({ [LAST_FOLDER_KEY]: folderId });
}

/**
 * Builds the form for a new bookmark, prefilled with a page's title and
 * URL when there is one, in the default folder.
 */
export async function newBookmarkForm(title: string, page?: { name: string; url: string }, preferredFolder?: string): Promise<BookmarkFormSpec> {
  const tree = await chrome.bookmarks.getTree();
  return {
    title,
    name: page?.name ?? "",
    url: page?.url ?? "",
    folderId: await defaultFolderId(tree, preferredFolder),
    folders: folderChoices(tree),
  };
}

/**
 * Builds the form for editing an existing bookmark, with its name, URL and
 * current folder.
 */
export async function editBookmarkForm(bookmarkId: string): Promise<BookmarkFormSpec> {
  const [node] = await chrome.bookmarks.get(bookmarkId);
  const tree = await chrome.bookmarks.getTree();
  return {
    title: "Edit bookmark",
    name: node.title,
    url: node.url ?? "",
    folderId: node.parentId ?? barFolderId(tree),
    folders: folderChoices(tree),
  };
}
