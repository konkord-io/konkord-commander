import { describe, expect, it } from "vitest";
import { dropIncognito } from "./incognito";

describe("dropIncognito", () => {
  it("keeps normal tabs and removes incognito ones", () => {
    const tabs = [
      { id: 1, incognito: false },
      { id: 2, incognito: true },
      { id: 3 },
    ];
    expect(dropIncognito(tabs).map((t) => t.id)).toEqual([1, 3]);
  });

  it("returns an empty list when every tab is incognito", () => {
    expect(dropIncognito([{ incognito: true }])).toEqual([]);
  });
});
