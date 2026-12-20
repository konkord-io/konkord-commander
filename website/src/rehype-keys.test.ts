import { describe, expect, it } from "vitest";
import rehypeKeys, { parseShortcut } from "./rehype-keys";

describe("parseShortcut", () => {
  it("splits symbol and spelled-out shortcuts into keys", () => {
    expect(parseShortcut("⌘⇧K")).toEqual({ keys: ["⌘", "⇧", "K"], plus: false });
    expect(parseShortcut("Ctrl+Shift+S")).toEqual({ keys: ["Ctrl", "Shift", "S"], plus: true });
    expect(parseShortcut("fn↑")).toEqual({ keys: ["fn", "↑"], plus: false });
    expect(parseShortcut("esc")).toEqual({ keys: ["esc"], plus: false });
    expect(parseShortcut("→")).toEqual({ keys: ["→"], plus: false });
  });

  it("leaves other code alone", () => {
    for (const text of ["description", "/history", "activeTab", "K", "1", "+", "Settings → Keyboard"]) {
      expect(parseShortcut(text)).toBeNull();
    }
  });
});

describe("rehypeKeys", () => {
  it("turns shortcut-only inline code into keys and skips code blocks", () => {
    const text = (value: string) => ({ type: "text", value });
    const tree = {
      type: "root",
      children: [
        { type: "element", tagName: "p", children: [{ type: "element", tagName: "code", children: [text("⌘↵")] }] },
        { type: "element", tagName: "pre", children: [{ type: "element", tagName: "code", children: [text("⌘↵")] }] },
      ],
    };
    rehypeKeys()(tree);
    const inline = tree.children[0].children[0] as { tagName: string; children: unknown[] };
    expect(inline.tagName).toBe("kbd");
    expect(inline.children).toHaveLength(2);
    expect(tree.children[1].children[0].tagName).toBe("code");
  });
});
