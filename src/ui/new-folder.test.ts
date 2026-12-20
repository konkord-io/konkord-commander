import { describe, expect, it } from "vitest";
import { newFolderFromText } from "./new-folder";

const folders = [
  { id: "1", path: "Bookmarks bar" },
  { id: "10", path: "Bookmarks bar / Work" },
  { id: "11", path: "Bookmarks bar / Work / Tools" },
  { id: "12", path: "Bookmarks bar / Home" },
  { id: "2", path: "Other bookmarks" },
];

describe("newFolderFromText", () => {
  it("puts a plain name inside the folder chosen in the form", () => {
    expect(newFolderFromText("Clients", folders, "12")).toEqual({ parentId: "12", parentPath: "Bookmarks bar / Home", name: "Clients" });
  });

  it("finds the folder before the last / like a folder search", () => {
    expect(newFolderFromText("work/clients", folders, "1")).toEqual({ parentId: "10", parentPath: "Bookmarks bar / Work", name: "clients" });
    expect(newFolderFromText("work/tools/ 2026 ", folders, "1")).toEqual({ parentId: "11", parentPath: "Bookmarks bar / Work / Tools", name: "2026" });
  });

  it("offers nothing without a name, for an unknown folder or for a name already there", () => {
    expect(newFolderFromText("work/", folders, "1")).toBeNull();
    expect(newFolderFromText("   ", folders, "1")).toBeNull();
    expect(newFolderFromText("zzzq/clients", folders, "1")).toBeNull();
    expect(newFolderFromText("work/TOOLS", folders, "1")).toBeNull();
  });

  it("puts a name after a leading / at the top, in Bookmarks bar", () => {
    expect(newFolderFromText("/Clients", folders, "11")).toEqual({ parentId: "1", parentPath: "Bookmarks bar", name: "Clients" });
    expect(newFolderFromText(" / Clients", folders, "11")?.parentId).toBe("1");
  });
});
