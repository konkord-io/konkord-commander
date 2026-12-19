import { describe, expect, it } from "vitest";
import { cleanTabSwitches, dropTabSwitch, pushTabSwitch } from "./recent-tabs";

describe("recent tabs", () => {
  it("puts the newest switch first and keeps one entry per tab", () => {
    const list = pushTabSwitch(pushTabSwitch(pushTabSwitch([], 1, 10), 2, 20), 1, 30);
    expect(list).toEqual([{ tabId: 1, at: 30 }, { tabId: 2, at: 20 }]);
  });

  it("trims to the cap", () => {
    let list = pushTabSwitch([], 0, 0, 3);
    for (let i = 1; i < 6; i++) list = pushTabSwitch(list, i, i, 3);
    expect(list.map((r) => r.tabId)).toEqual([5, 4, 3]);
  });

  it("forgets a closed tab", () => {
    expect(dropTabSwitch([{ tabId: 1, at: 1 }, { tabId: 2, at: 2 }], 1)).toEqual([{ tabId: 2, at: 2 }]);
  });

  it("cleans what was stored", () => {
    expect(cleanTabSwitches("x")).toEqual([]);
    expect(cleanTabSwitches([{ tabId: 1, at: 5 }, { tabId: "a", at: 9 }, null, { tabId: 2, at: 8 }])).toEqual([{ tabId: 2, at: 8 }, { tabId: 1, at: 5 }]);
  });
});
