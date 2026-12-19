import { isModifierKey } from "../shared/shortcut";
import type { ActionIcon } from "../shared/action-icons";
import { el } from "../shared/dom";
import type { PaletteKeyId } from "../shared/palette-keys";
import type { PaletteWidth } from "../shared/settings";

export type MenuLink = "feedback" | "manual" | "changelog";

export interface ViewMenuHost {
  keyLabel(id: PaletteKeyId): string;
  version: string;
  icon(name: ActionIcon): SVGSVGElement;
  width(): PaletteWidth;
  setWidth(width: PaletteWidth): void;
  switchRows(): void;
  showKeys(): void;
  showAbout(): void;
  openLink(link: MenuLink): void;
  openSettings: (() => void) | null;
  settingsLabel(): string;
}

export interface ViewMenu {
  button: HTMLButtonElement;
  element: HTMLElement;
  isOpen(): boolean;
  toggle(): void;
  close(): void;
  refresh(): void;
  syncLabels(): void;
  handleKey(e: KeyboardEvent): boolean;
}

type Entry = MenuLink | "about" | "rows" | "width" | "keys" | "settings";

const WIDTHS: [PaletteWidth, string][] = [
  ["small", "Small"],
  ["normal", "Normal"],
  ["wide", "Wide"],
];

const ICONS: Record<Entry, ActionIcon> = {
  feedback: "feedback",
  manual: "manual",
  changelog: "changelog",
  about: "info",
  rows: "rows",
  width: "width",
  keys: "keyboard",
  settings: "gear",
};

const SEPARATE_AFTER: Entry[] = ["about", "keys"];

/**
 * Builds the palette's gear menu, in the manner of Raycast's: a round gear
 * pill for the footer with its shortcut written beside the gear, and the
 * popup it opens above the footer's right end. The popup names the extension and its version, then lists Send
 * feedback, Manual, Changelog and About; Switch row style, a Small /
 * Normal / Wide width switch and Keyboard shortcuts; and Settings. While
 * open, handleKey takes ↑↓ to move, ←→ to change the width, ↵ to choose
 * and esc to close; any other key closes the menu and goes on to the
 * palette.
 */
export function createViewMenu(host: ViewMenuHost): ViewMenu {
  const button = el("button", "bp-gear");
  button.type = "button";
  button.setAttribute("aria-haspopup", "menu");
  button.setAttribute("aria-expanded", "false");
  const keyText = el("span", "bp-gear-key");
  button.append(host.icon("gear"), keyText);

  /**
   * Writes the gear menu's current shortcut on the button and its tooltip.
   */
  const syncLabels = (): void => {
    keyText.textContent = host.keyLabel("menu");
    button.title = `Konkord Commander menu (${host.keyLabel("menu")})`;
  };
  syncLabels();
  const element = el("div", "bp-menu");
  element.setAttribute("role", "menu");
  element.hidden = true;
  let open = false;
  let at = 0;

  /**
   * Lists the menu's entries in order; Settings only where the palette
   * can open the settings page.
   */
  const entries = (): Entry[] => {
    const all: Entry[] = ["feedback", "manual", "changelog", "about", "rows", "width", "keys"];
    return host.openSettings ? [...all, "settings"] : all;
  };

  /**
   * Names an entry as the menu shows it.
   */
  const labelOf = (entry: Entry): string =>
    ({
      feedback: "Send feedback",
      manual: "Manual",
      changelog: "Changelog",
      about: "About Konkord Commander",
      rows: "Switch row style",
      width: "Width",
      keys: "Keyboard shortcuts",
      settings: host.settingsLabel(),
    })[entry];

  /**
   * Gives the key cap an entry shows, if it has a shortcut of its own.
   */
  const keysOf = (entry: Entry): string | undefined =>
    entry === "rows" ? host.keyLabel("rows") : entry === "keys" ? host.keyLabel("keys") : undefined;

  /**
   * Builds the width switch shown at the end of the Width entry.
   */
  const widthSwitch = (): HTMLElement => {
    const seg = el("span", "bp-menu-seg");
    for (const [value, label] of WIDTHS) {
      const option = el("button", value === host.width() ? "bp-menu-seg-on" : "", label);
      option.type = "button";
      option.dataset.menuWidth = value;
      seg.append(option);
    }
    return seg;
  };

  /**
   * Draws the header and the entries again, after a move or a change.
   */
  const render = (): void => {
    element.textContent = "";
    element.append(el("div", "bp-menu-head", `Konkord Commander v${host.version}`));
    entries().forEach((entry, index) => {
      const row = el("div", "bp-menu-item");
      row.setAttribute("role", "menuitem");
      row.dataset.index = String(index);
      if (index === at) row.classList.add("bp-menu-active");
      row.append(host.icon(ICONS[entry]), el("span", "bp-menu-label", labelOf(entry)));
      const keys = keysOf(entry);
      if (keys) row.append(el("kbd", "bp-kbd", keys));
      if (entry === "width") row.append(widthSwitch());
      element.append(row);
      if (SEPARATE_AFTER.includes(entry) && index < entries().length - 1) element.append(el("div", "bp-menu-sep"));
    });
  };

  /**
   * Opens or closes the menu, starting at its first entry when opened.
   */
  const setOpen = (next: boolean): void => {
    open = next;
    at = 0;
    element.hidden = !open;
    button.classList.toggle("bp-gear-on", open);
    button.setAttribute("aria-expanded", String(open));
    if (open) render();
  };

  /**
   * Steps the width one size smaller or larger, stopping at the ends.
   */
  const stepWidth = (step: number): void => {
    const i = WIDTHS.findIndex(([w]) => w === host.width());
    const next = WIDTHS[Math.min(Math.max(i + step, 0), WIDTHS.length - 1)][0];
    if (next !== host.width()) host.setWidth(next);
    render();
  };

  /**
   * Runs an entry: switches the row style or the width in place and keeps
   * the menu open, or closes it and opens a link, /about, the shortcuts
   * or the settings page.
   */
  const choose = (index: number): void => {
    const entry = entries()[index];
    if (entry === "rows") {
      host.switchRows();
      render();
      return;
    }
    if (entry === "width") {
      const i = WIDTHS.findIndex(([w]) => w === host.width());
      host.setWidth(WIDTHS[(i + 1) % WIDTHS.length][0]);
      render();
      return;
    }
    setOpen(false);
    if (entry === "keys") host.showKeys();
    else if (entry === "about") host.showAbout();
    else if (entry === "settings") host.openSettings?.();
    else host.openLink(entry);
  };

  button.addEventListener("mousedown", (e) => e.preventDefault());
  button.addEventListener("click", () => setOpen(!open));
  element.addEventListener("mousedown", (e) => e.preventDefault());
  element.addEventListener("mousemove", (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>(".bp-menu-item");
    if (row && Number(row.dataset.index) !== at) {
      at = Number(row.dataset.index);
      for (const item of element.querySelectorAll(".bp-menu-item")) item.classList.toggle("bp-menu-active", item === row);
    }
  });
  element.addEventListener("click", (e) => {
    const target = e.target as HTMLElement;
    const width = target.closest<HTMLElement>("[data-menu-width]")?.dataset.menuWidth as PaletteWidth | undefined;
    if (width) {
      host.setWidth(width);
      render();
      return;
    }
    const row = target.closest<HTMLElement>(".bp-menu-item");
    if (row) choose(Number(row.dataset.index));
  });

  return {
    button,
    element,
    syncLabels,
    isOpen: () => open,
    toggle: () => setOpen(!open),
    close: () => {
      if (open) setOpen(false);
    },
    refresh: () => {
      if (open) render();
    },
    handleKey(e) {
      if (!open) return false;
      const count = entries().length;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        at = (at + (e.key === "ArrowDown" ? 1 : count - 1)) % count;
        render();
      } else if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && entries()[at] === "width") {
        stepWidth(e.key === "ArrowRight" ? 1 : -1);
      } else if (e.key === "Enter") {
        choose(at);
      } else if (e.key === "Escape") {
        setOpen(false);
      } else {
        if (!isModifierKey(e.key)) setOpen(false);
        return false;
      }
      return true;
    },
  };
}
