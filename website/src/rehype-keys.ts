type HastNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

const NAMED = ["Ctrl", "Shift", "Alt", "Cmd", "Option", "esc", "Esc", "Tab", "PgUp", "PgDn", "fn", "Enter", "Space", "Home", "End", "Delete", "Backspace"];
const SYMBOLS = "⌘⇧⌥⌃↑↓←→↵⌫⇥";
const MODIFIERS = new Set(["⌘", "⇧", "⌥", "⌃", "Ctrl", "Shift", "Alt", "Cmd", "Option", "fn"]);
const TOKEN = new RegExp(`^(?:${NAMED.join("|")}|[${SYMBOLS}]|[A-Z0-9])`);

/**
 * Splits a piece of inline code into the keys of one shortcut, such as
 * ⌘⇧K into ⌘, ⇧, K or Ctrl+Shift+S into Ctrl, Shift, S. Returns null when
 * the text is anything other than a shortcut, so ordinary code stays code.
 * A lone letter or digit counts only after a modifier.
 */
export function parseShortcut(text: string): { keys: string[]; plus: boolean } | null {
  const s = text.trim();
  if (!s || s.length > 24) return null;
  const plus = s.length > 1 && s.includes("+");
  const parts = plus ? s.split("+") : [s];
  const keys: string[] = [];
  for (const part of parts) {
    let rest = part;
    if (!rest) return null;
    while (rest) {
      const m = TOKEN.exec(rest);
      if (!m) return null;
      keys.push(m[0]);
      rest = rest.slice(m[0].length);
    }
  }
  const last = keys[keys.length - 1];
  if (/^[A-Z0-9]$/.test(last) && !keys.slice(0, -1).some((k) => MODIFIERS.has(k))) return null;
  return { keys, plus };
}

/**
 * Builds the markup for one shortcut: an outer kbd holding one kbd per key,
 * with a + between the keys when the docs spell it with one (Ctrl+N).
 */
function shortcutNode(keys: string[], plus: boolean): HastNode {
  const children: HastNode[] = [];
  keys.forEach((key, i) => {
    if (i > 0 && plus) children.push({ type: "element", tagName: "span", properties: { className: ["kc-plus"] }, children: [{ type: "text", value: "+" }] });
    children.push({ type: "element", tagName: "kbd", properties: {}, children: [{ type: "text", value: key }] });
  });
  return { type: "element", tagName: "kbd", properties: { className: ["kc-keys"] }, children };
}

/**
 * Rehype plugin for the docs: inline code that holds only a keyboard
 * shortcut is shown as keys instead of code. Code blocks and any other
 * inline code are left alone.
 */
export default function rehypeKeys() {
  /**
   * Walks the tree and swaps each shortcut-only inline code element in place.
   */
  function walk(node: HastNode, parent: HastNode | null): void {
    if (node.type === "element" && node.tagName === "code" && parent?.tagName !== "pre") {
      const only = node.children?.length === 1 ? node.children[0] : null;
      const parsed = only?.type === "text" && only.value ? parseShortcut(only.value) : null;
      if (parsed) Object.assign(node, shortcutNode(parsed.keys, parsed.plus));
      return;
    }
    node.children?.forEach((child) => walk(child, node));
  }
  return (tree: HastNode) => walk(tree, null);
}
