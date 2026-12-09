/**
 * Creates an element with an optional class name and text, keeping DOM
 * building code short without resorting to innerHTML. Shared by the palette
 * and the options page.
 */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}
