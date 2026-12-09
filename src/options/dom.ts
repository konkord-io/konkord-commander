import { el } from "../shared/dom";

/**
 * Creates a plain button with a label and a click handler.
 */
export function button(label: string, onClick: () => void, className = "opt-button"): HTMLButtonElement {
  const b = el("button", className, label);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

/**
 * Looks up an element the options page HTML is known to contain, failing
 * loudly if the markup and the script drift apart.
 */
export function byId<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing #${id} in options.html`);
  return node as T;
}
