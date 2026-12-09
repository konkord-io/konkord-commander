import { el } from "../shared/dom";
import { rankByFields, splitTerms } from "../shared/fuzzy";
import type { BookmarkFormSpec, BookmarkFormValue, FolderChoice } from "../shared/types";

export interface BookmarkFormHandle {
  element: HTMLElement;
  focus(): void;
  value(): BookmarkFormValue;
}

interface BookmarkFormCallbacks {
  onSubmit(): void;
  onBack(): void;
}

/**
 * Builds one labelled text field of the form.
 */
function field(label: string, value: string, placeholder: string): { row: HTMLLabelElement; input: HTMLInputElement } {
  const row = el("label", "bp-field");
  const input = el("input", "bp-field-input");
  input.type = "text";
  input.spellcheck = false;
  input.autocomplete = "off";
  input.value = value;
  input.placeholder = placeholder;
  row.append(el("span", "bp-field-label", label), input);
  return { row, input };
}

/**
 * Builds the bookmark form shown inside the palette: Name and URL fields,
 * and a Folder field that fuzzy-filters the folder list below it. The
 * highlighted folder is the one the bookmark is saved to; typing picks the
 * best match, ↑↓ move through the list and a click picks a folder. Tab
 * moves between fields, ↵ saves from any field and esc goes back.
 */
export function createBookmarkForm(spec: BookmarkFormSpec, callbacks: BookmarkFormCallbacks): BookmarkFormHandle {
  const form = el("div", "bp-form");
  const name = field("Name", spec.name, "Bookmark name");
  const url = field("URL", spec.url, "https://…");
  const folder = field("Folder", "", "");
  const list = el("ul", "bp-folders");
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", "Folders");
  form.append(name.row, url.row, folder.row, list);

  let chosen: string = spec.folderId;
  let shown: FolderChoice[] = spec.folders;

  /**
   * Shows the chosen folder's path as the Folder field's placeholder, so it
   * is visible before anything is typed there.
   */
  const syncPlaceholder = (): void => {
    const current = spec.folders.find((f) => f.id === chosen);
    folder.input.placeholder = current ? current.path : "Type to find a folder";
  };

  /**
   * Draws the folder list for what is typed in the Folder field, with the
   * chosen folder highlighted and scrolled into view.
   */
  const renderFolders = (): void => {
    list.textContent = "";
    shown.forEach((f) => {
      const row = el("li", "bp-folder", f.path);
      row.setAttribute("role", "option");
      row.dataset.id = f.id;
      if (f.id === chosen) row.setAttribute("aria-selected", "true");
      list.append(row);
    });
    list.querySelector<HTMLElement>("[aria-selected]")?.scrollIntoView({ block: "nearest" });
    syncPlaceholder();
  };

  /**
   * Filters the folders by the Folder field and picks the best match.
   */
  const filter = (): void => {
    const terms = splitTerms(folder.input.value);
    shown = terms.length ? rankByFields(spec.folders, terms, (f) => [{ text: f.path, weight: 1 }]).map((r) => r.item) : spec.folders;
    if (terms.length && shown[0]) chosen = shown[0].id;
    renderFolders();
  };

  /**
   * Moves the chosen folder up or down the shown list, wrapping around.
   */
  const step = (by: number): void => {
    if (shown.length === 0) return;
    const at = shown.findIndex((f) => f.id === chosen);
    chosen = shown[(at + by + shown.length) % shown.length].id;
    renderFolders();
  };

  folder.input.addEventListener("input", filter);
  form.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      callbacks.onSubmit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      callbacks.onBack();
    } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && e.target === folder.input) {
      e.preventDefault();
      step(e.key === "ArrowDown" ? 1 : -1);
    }
  });
  list.addEventListener("mousedown", (e) => e.preventDefault());
  list.addEventListener("click", (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>(".bp-folder");
    if (!row?.dataset.id) return;
    chosen = row.dataset.id;
    renderFolders();
  });
  renderFolders();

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
     * Reads what the form holds now: name, URL and chosen folder.
     */
    value() {
      return { name: name.input.value, url: url.input.value, folderId: chosen };
    },
  };
}
