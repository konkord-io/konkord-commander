import { rankByFields, type Ranked } from "../../shared/fuzzy";
import { quantity } from "../../shared/text";
import { hasNeverOpenedScheme } from "../../shared/link-rules";

type Node = chrome.bookmarks.BookmarkTreeNode;

export interface BookmarkEntry {
  id: string;
  title: string;
  url: string;
  path: string;
  parentId: string;
  folderIds: string[];
  dateAdded: number;
}

export interface FolderNode {
  id: string;
  title: string;
  ancestors: string[];
  folders: string[];
  bookmarks: string[];
  bookmarkCount: number;
  folderCount: number;
}

export interface BookmarkIndex {
  entries: BookmarkEntry[];
  byId: Map<string, BookmarkEntry>;
  folders: Map<string, FolderNode>;
  rootId?: string;
  barId?: string;
  top: string[];
}

export interface FolderListing {
  folders: FolderNode[];
  bookmarks: BookmarkEntry[];
}

export interface PlaceListing extends FolderListing {
  after: FolderNode[];
}

/**
 * Shortens a URL to a readable name ("github.com/acme" rather than
 * "https://www.github.com/acme/") for bookmarks that have no title; result
 * rows still show the full URL.
 */
export function toDisplayUrl(url: string): string {
  return url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
}

/**
 * Indexes Chrome's bookmark tree for searching and browsing: every bookmark
 * as a searchable entry carrying its folder path ("Bookmarks bar / Work")
 * and the ids of every folder above it, outermost first, and
 * every folder with its subfolders and bookmarks in Chrome's order and how
 * many bookmarks and folders it holds at any depth. Skips
 * bookmarklets, because MV3 extensions cannot run javascript: URLs.
 */
export function buildIndex(tree: Node[]): BookmarkIndex {
  const index: BookmarkIndex = { entries: [], byId: new Map(), folders: new Map(), top: [] };

  /**
   * Walks one folder's children depth-first, adding its bookmarks and
   * subfolders to the index, and returns how many bookmarks and folders it
   * holds at any depth.
   */
  const walk = (folder: FolderNode, nodes: Node[], path: string[]): [number, number] => {
    let bookmarks = 0;
    let folders = 0;
    const folderIds = [...folder.ancestors, folder.id];
    for (const node of nodes) {
      if (node.url) {
        if (hasNeverOpenedScheme(node.url)) continue;
        const entry: BookmarkEntry = {
          id: node.id,
          title: node.title || toDisplayUrl(node.url),
          url: node.url,
          path: path.join(" / "),
          parentId: folder.id,
          folderIds,
          dateAdded: node.dateAdded ?? 0,
        };
        index.entries.push(entry);
        index.byId.set(entry.id, entry);
        folder.bookmarks.push(entry.id);
        bookmarks++;
      } else if (node.children) {
        const isTop = folder.id === index.rootId;
        const isBar = isTop && (node.folderType === "bookmarks-bar" || node.id === "1");
        if (isTop) index.top.push(node.id);
        if (isBar) index.barId ??= node.id;
        const child: FolderNode = { id: node.id, title: node.title, ancestors: folderIds, folders: [], bookmarks: [], bookmarkCount: 0, folderCount: 0 };
        index.folders.set(child.id, child);
        folder.folders.push(child.id);
        const [b, f] = walk(child, node.children, node.title ? [...path, node.title] : path);
        child.bookmarkCount = b;
        child.folderCount = f;
        bookmarks += b;
        folders += f + 1;
      }
    }
    return [bookmarks, folders];
  };

  for (const root of tree) {
    const node: FolderNode = { id: root.id, title: root.title, ancestors: [], folders: [], bookmarks: [], bookmarkCount: 0, folderCount: 0 };
    index.rootId ??= root.id;
    index.folders.set(node.id, node);
    const [b, f] = walk(node, root.children ?? [], root.title ? [root.title] : []);
    node.bookmarkCount = b;
    node.folderCount = f;
  }
  return index;
}

/**
 * Tells whether a bookmark sits inside one of the given folders, at any
 * depth. An empty scope means every bookmark.
 */
export function inScope(entry: BookmarkEntry, scope: string[]): boolean {
  return scope.length === 0 || entry.folderIds.some((f) => scope.includes(f));
}

/**
 * Lists the folders of a command's scope that still exist, so a command
 * whose other folders were deleted behaves like a one-folder command.
 */
function liveRoots(index: BookmarkIndex, roots: string[]): string[] {
  return roots.filter((id) => index.folders.has(id));
}

/**
 * Cuts a chain of folder ids (outermost first) down to the part below the
 * top of a search's scope: for all bookmarks, below Chrome's invisible root
 * and the bookmarks bar, whose contents the top level shows; for a
 * one-folder command, below that folder; for a command with several
 * folders, from the outermost of its folders on, since its top level lists
 * those folders. Returns null when the chain lies outside the scope.
 */
function belowTop(index: BookmarkIndex, roots: string[], chain: string[]): string[] | null {
  const live = liveRoots(index, roots);
  if (roots.length === 0) {
    const rest = chain.filter((id) => id !== index.rootId);
    return rest[0] === index.barId ? rest.slice(1) : rest;
  }
  if (live.length === 1) {
    const at = chain.indexOf(live[0]);
    return at < 0 ? null : chain.slice(at + 1);
  }
  const at = chain.findIndex((id) => live.includes(id));
  return at < 0 ? null : chain.slice(at);
}

/**
 * Finds where a folder sits as seen from the top of a search's scope: the
 * folders to step through from there, outermost first, which the palette
 * shows as chips in the search field. An empty list is the top level
 * itself (the bookmarks bar for all bookmarks, or a one-folder command's
 * folder); null means the folder is unknown or outside the scope.
 */
export function folderPath(index: BookmarkIndex, roots: string[], folderId: string | undefined): FolderNode[] | null {
  if (!folderId) return [];
  const node = index.folders.get(folderId);
  if (!node) return null;
  const ids = belowTop(index, roots, [...node.ancestors, node.id]);
  return ids ? ids.map((id) => index.folders.get(id)).filter((f): f is FolderNode => !!f) : null;
}

/**
 * Lists what a place shows before anything is typed, folders first, then
 * bookmarks, each in Chrome's order, then the folders that come after
 * them (after). Inside a folder that is its own contents. At the top of
 * all bookmarks it is the bookmarks bar as Chrome shows it, followed by
 * the other top-level folders (Other bookmarks, and Mobile bookmarks) that
 * hold anything. At the top of a one-folder command it is that folder's
 * contents, and a command with several folders lists those folders.
 */
export function listFolder(index: BookmarkIndex, roots: string[], path: FolderNode[]): PlaceListing {
  /**
   * Looks up folders by id, skipping any that are gone.
   */
  const nodes = (ids: string[]): FolderNode[] => ids.map((id) => index.folders.get(id)).filter((f): f is FolderNode => !!f);
  /**
   * Looks up bookmarks by id, skipping any that are gone or left out.
   */
  const marks = (ids: string[]): BookmarkEntry[] => ids.map((id) => index.byId.get(id)).filter((e): e is BookmarkEntry => !!e);
  const here = path.at(-1);
  if (here) return { folders: nodes(here.folders), bookmarks: marks(here.bookmarks), after: [] };
  const live = liveRoots(index, roots);
  if (roots.length > 0 && live.length !== 1) return { folders: nodes(live), bookmarks: [], after: [] };
  const top = index.folders.get(roots.length ? live[0] : (index.barId ?? ""));
  const after = roots.length ? [] : nodes(index.top.filter((id) => id !== index.barId)).filter((f) => f.bookmarkCount + f.folderCount > 0);
  return { folders: nodes(top?.folders ?? []), bookmarks: marks(top?.bookmarks ?? []), after };
}

/**
 * Collects what typing searches at a place: every bookmark and folder
 * inside it, at any depth. At the top of all bookmarks that is every
 * bookmark and every folder but Chrome's root and the bookmarks bar; at the
 * top of a command, everything inside its folders (and, with several
 * folders, those folders themselves, which its top level lists).
 */
export function searchPool(index: BookmarkIndex, roots: string[], path: FolderNode[]): FolderListing {
  const here = path.at(-1);
  const live = liveRoots(index, roots);
  const folders = [...index.folders.values()].filter((f) => {
    if (here) return f.ancestors.includes(here.id);
    if (roots.length === 0) return f.id !== index.rootId && f.id !== index.barId;
    if (live.length === 1) return f.ancestors.includes(live[0]);
    return live.includes(f.id) || f.ancestors.some((id) => live.includes(id));
  });
  const scope = here ? [here.id] : roots;
  return { folders, bookmarks: index.entries.filter((e) => inScope(e, scope)) };
}

/**
 * Writes where something lies as seen from a place, as the folder names
 * between them joined with " / ": below the folder you are in, below a
 * one-folder command's folder, or from the outermost folder of a command
 * with several. At the top of all bookmarks it is the full path, as
 * before, with how much of its leading "Bookmarks bar / " may be dropped
 * when it does not fit.
 */
export function placeDetail(index: BookmarkIndex, roots: string[], path: FolderNode[], chain: string[]): { text: string; trim?: number } {
  const here = path.at(-1);
  /**
   * Joins the names of the given folders with " / ".
   */
  const titles = (ids: string[]): string => ids.map((id) => index.folders.get(id)?.title ?? "").filter(Boolean).join(" / ");
  if (here) {
    const at = chain.indexOf(here.id);
    return { text: titles(at < 0 ? chain : chain.slice(at + 1)) };
  }
  if (roots.length) return { text: titles(belowTop(index, roots, chain) ?? chain) };
  const full = chain.filter((id) => id !== index.rootId);
  const text = titles(full);
  const bar = index.folders.get(index.barId ?? "");
  return full[0] === index.barId && full.length > 1 && bar?.title ? { text, trim: bar.title.length + 3 } : { text };
}

/**
 * Finds the folders whose name matches what was typed, best first: every
 * word must appear in the folder's name or in where it lies (detail), and
 * at least one in its name, so typing "prod" lists a Prod folder but not
 * every folder inside it.
 */
export function matchFolders(folders: FolderNode[], terms: string[], detail: (folder: FolderNode) => string, pathWeight: number): Ranked<FolderNode>[] {
  return rankByFields(folders, terms, (f) => [
    { text: f.title, weight: 1 },
    { text: detail(f), weight: pathWeight },
  ]).filter((r) => (r.positions[0]?.length ?? 0) > 0);
}

/**
 * Says what a folder holds at any depth, as a folder row's second line:
 * "12 bookmarks · 3 folders", leaving out the folders when there are none.
 */
export function folderSummary(folder: FolderNode): string {
  const bookmarks = quantity(folder.bookmarkCount, "bookmark");
  return folder.folderCount ? `${bookmarks} · ${quantity(folder.folderCount, "folder")}` : bookmarks;
}
