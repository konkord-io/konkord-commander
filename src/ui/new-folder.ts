import { rankByFields, splitTerms } from "../shared/fuzzy";
import type { FolderChoice } from "../shared/types";

export interface NewFolder {
  parentId: string;
  parentPath: string;
  name: string;
}

/**
 * Reads what was typed in the folder list as a folder to create. The part
 * after the last "/" is the new folder's name; the part before it is
 * searched for like any folder search ("work" finds Bookmarks bar / Work,
 * "work/tools" finds Tools inside Work) and the best match holds the new
 * folder. Without a "/" the new folder goes inside currentId, the folder
 * chosen in the form. Gives null when there is no name, when the part
 * before the "/" matches no folder, or when the folder it would hold
 * already has a folder of that name, which the list then shows instead.
 */
export function newFolderFromText(text: string, folders: FolderChoice[], currentId: string): NewFolder | null {
  const at = text.lastIndexOf("/");
  const name = text.slice(at + 1).trim();
  const head = at < 0 ? "" : text.slice(0, at);
  if (!name) return null;
  let parent = folders.find((f) => f.id === currentId);
  const terms = splitTerms(head.replace(/\//g, " "));
  if (terms.length > 0) {
    const [best] = rankByFields(folders, terms, (f) => {
      const cut = f.path.lastIndexOf(" / ");
      return [
        { text: cut < 0 ? f.path : f.path.slice(cut + 3), weight: 1 },
        { text: cut < 0 ? "" : f.path.slice(0, cut), weight: 0.5 },
      ];
    });
    parent = best?.item;
  }
  if (!parent) return null;
  const taken = folders.some((f) => f.path.toLowerCase() === `${parent.path} / ${name}`.toLowerCase());
  return taken ? null : { parentId: parent.id, parentPath: parent.path, name };
}
