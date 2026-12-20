import { el } from "../shared/dom";
import type { BookmarkFormSpec, BookmarkFormValue } from "../shared/types";
import { isSaveChord } from "../shared/platform";
import { textField, type PickRequest } from "./form-field";
import { newFolderFromText, type NewFolder } from "./new-folder";

export interface BookmarkFormHandle {
  element: HTMLElement;
  focus(): void;
  value(): BookmarkFormValue;
}

interface BookmarkFormCallbacks {
  onSubmit(): void;
  onBack(): void;
  choose(request: PickRequest): void;
}

const NEW_FOLDER_ID = "new-folder";

/**
 * Splits a folder path such as "Bookmarks bar / Work / Tools" into the
 * folder's own name and the path of the folders above it.
 */
export function splitFolderPath(path: string): { name: string; parent: string } {
  const at = path.lastIndexOf(" / ");
  return at < 0 ? { name: path, parent: "" } : { name: path.slice(at + 3), parent: path.slice(0, at) };
}

/**
 * Builds the bookmark form shown inside the palette: Name and URL fields
 * and a Folder field showing the chosen folder. ↵ in Name or URL moves to
 * the next field; ↵, ↓ or a click on Folder opens the folders as a list in
 * the palette, where ↵ picks one and esc comes back. Typing a name there
 * that is no folder, or a path such as "work/clients", offers a new folder
 * (see newFolderFromText), which is created when the bookmark is saved.
 * ⌘↵ saves from any field and esc goes back.
 */
export function createBookmarkForm(spec: BookmarkFormSpec, callbacks: BookmarkFormCallbacks): BookmarkFormHandle {
  const form = el("div", "bp-form");
  const name = textField("Name", spec.name, "Bookmark name");
  const url = textField("URL", spec.url, "https://…", true);
  const folderRow = el("div", "bp-box bp-select");
  folderRow.tabIndex = 0;
  folderRow.setAttribute("role", "button");
  folderRow.setAttribute("aria-haspopup", "listbox");
  const folderName = el("span", "bp-select-value");
  const folderParent = el("span", "bp-select-detail");
  const folderLine = el("div", "bp-select-line");
  folderLine.append(folderName, folderParent, el("span", "bp-select-arrow", "›"));
  folderRow.append(el("span", "bp-box-label", "Folder"), folderLine);
  form.append(name.row, url.row, folderRow);

  let chosen = spec.folderId;
  let created: NewFolder | null = null;

  /**
   * Shows the chosen folder's name, with the folders above it in grey.
   */
  const renderFolder = (): void => {
    if (created) {
      folderName.textContent = created.name;
      folderParent.textContent = created.parentPath;
      return;
    }
    const current = spec.folders.find((f) => f.id === chosen);
    const { name: own, parent } = splitFolderPath(current?.path ?? "Choose a folder");
    folderName.textContent = own;
    folderParent.textContent = parent;
  };

  /**
   * Opens the folder list in the palette with the chosen folder selected,
   * or, when a new folder is waiting to be created, the folder that will
   * hold it, since that is where a typed name goes. When one is picked, it
   * becomes the chosen folder; the New folder row makes the folder it
   * offers the chosen one instead. Focus comes back to the Folder field
   * either way.
   */
  const openFolders = (): void => {
    let offered: NewFolder | null = null;
    callbacks.choose({
      placeholder: "Search, or type a new folder like work/clients",
      tag: "Folder",
      enterLabel: "Choose folder",
      selectedId: created ? created.parentId : chosen,
      options: spec.folders.map((f) => {
        const { name: own, parent } = splitFolderPath(f.path);
        return { id: f.id, title: own, detail: parent };
      }),
      extra(text) {
        offered = newFolderFromText(text, spec.folders, created?.parentId ?? chosen);
        if (!offered) return null;
        return {
          option: { id: NEW_FOLDER_ID, title: `New folder “${offered.name}”`, detail: `in ${offered.parentPath}`, newFolder: true, enterLabel: "Create folder" },
          first: text.includes("/"),
        };
      },
      onChosen(id) {
        if (id === NEW_FOLDER_ID && offered) {
          created = offered;
          chosen = offered.parentId;
        } else if (id) {
          created = null;
          chosen = id;
        }
        renderFolder();
        folderRow.focus({ preventScroll: true });
      },
    });
  };

  folderRow.addEventListener("click", openFolders);
  form.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (isSaveChord(e)) {
      e.preventDefault();
      callbacks.onSubmit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      callbacks.onBack();
    } else if (e.target === folderRow && (e.key === "Enter" || e.key === " " || e.key === "ArrowDown")) {
      e.preventDefault();
      openFolders();
    } else if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (e.target === name.input) url.input.focus({ preventScroll: true });
      else if (e.target === url.input) folderRow.focus({ preventScroll: true });
    }
  });
  renderFolder();

  return {
    element: form,
    /**
     * Puts the caret in the first empty field, or in Name when all are
     * filled, ready to type.
     */
    focus() {
      const target = !name.input.value ? name.input : !url.input.value ? url.input : name.input;
      target.focus({ preventScroll: true });
      target.select();
    },
    /**
     * Reads what the form holds now: name, URL and chosen folder, or the
     * new folder to create (newFolder) and the folder that holds it.
     */
    value() {
      return { name: name.input.value, url: url.input.value, folderId: chosen, ...(created ? { newFolder: created.name } : {}) };
    },
  };
}
