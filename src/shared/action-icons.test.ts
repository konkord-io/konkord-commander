import { describe, expect, it } from "vitest";
import { ACTION_ICONS, iconForAction } from "./action-icons";

describe("iconForAction", () => {
  it("uses the icon an action names", () => {
    expect(iconForAction({ icon: "hide", kind: "form" })).toBe("hide");
  });

  it("falls back to an icon that fits what the action does", () => {
    expect(iconForAction({ kind: "run", danger: true })).toBe("trash");
    expect(iconForAction({ kind: "confirm", danger: true })).toBe("trash");
    expect(iconForAction({ kind: "copy" })).toBe("copy");
    expect(iconForAction({ kind: "open" })).toBe("open");
    expect(iconForAction({ kind: "form" })).toBe("edit");
    expect(iconForAction({ kind: "run" })).toBe("run");
  });

  it("only draws with plain shapes", () => {
    for (const markup of Object.values(ACTION_ICONS)) expect(markup).toMatch(/^(<(path|rect|circle) [^<>]*\/>)+$/);
  });
});
