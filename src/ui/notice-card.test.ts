import { describe, expect, it } from "vitest";
import { noticeContent } from "./notice-card";

describe("noticeContent", () => {
  it("welcomes with Open settings first, then the manual", () => {
    const welcome = noticeContent({ id: "welcome", kind: "welcome" }, true);
    expect(welcome.title).toBe("Welcome to Konkord Commander");
    expect(welcome.body).toContain("GitHub repos and your own services");
    expect(welcome.buttons.map((b) => b.target)).toEqual(["settings", "manual"]);
  });

  it("leaves Open settings out where the palette cannot open Settings", () => {
    expect(noticeContent({ id: "welcome", kind: "welcome" }, false).buttons.map((b) => b.target)).toEqual(["manual"]);
  });

  it("names the new version and links its changelog", () => {
    const update = noticeContent({ id: "update:1.3.0", kind: "update", version: "1.3.0" }, true);
    expect(update.title).toBe("Updated to 1.3.0");
    expect(update.body).toBe("See what changed in this version.");
    expect(update.buttons).toEqual([{ label: "What's new", target: "changelog" }]);
  });
});
