import { el } from "../shared/dom";

const ICONS = {
  github:
    '<path d="M9 19c-4 1.5-4-2-6-2.5m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1-.3-3.4 1.3a11.6 11.6 0 0 0-6 0C6.8 2.3 5.8 2.6 5.8 2.6a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4.4 9c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  plug: '<path d="M9 7V3M15 7V3M7 7h10v4a5 5 0 0 1-10 0zM12 16v5"/>',
  stack: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  hide: '<path d="M3 3l18 18"/><path d="M10.6 6.1A9.7 9.7 0 0 1 12 6c5 0 8.5 4.5 9 6a11 11 0 0 1-2.4 3.3M6.6 6.6C4.4 8 3.3 10.1 3 12c.5 1.5 4 6 9 6 1.6 0 3-.4 4.3-1.1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
} as const;

export type OptionIcon = keyof typeof ICONS;

/**
 * Fills an icon tile with one of the settings page's line icons.
 */
export function fillIcon(tile: HTMLElement, name: OptionIcon): HTMLElement {
  tile.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  return tile;
}

/**
 * Creates an icon tile, the rounded square shown at the start of a list
 * row or a source card.
 */
export function iconTile(name: OptionIcon): HTMLElement {
  return fillIcon(el("span", "opt-ico"), name);
}

/**
 * Fills every icon tile the page's HTML names with data-icon.
 */
export function fillPageIcons(): void {
  for (const tile of document.querySelectorAll<HTMLElement>(".opt-ico[data-icon]")) {
    fillIcon(tile, tile.dataset.icon as OptionIcon);
  }
}
