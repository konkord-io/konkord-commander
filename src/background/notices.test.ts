import { beforeEach, describe, expect, it, vi } from "vitest";
import { currentNotice, dismissNotice, noticeForInstall, rememberInstall } from "./notices";

let sync: Record<string, unknown> = {};
let local: Record<string, unknown> = {};

/**
 * Builds one area of chrome.storage kept in memory, reading and writing
 * the given object.
 */
function area(read: () => Record<string, unknown>) {
  return {
    get: async (key?: string | null) => (key == null ? { ...read() } : key in read() ? { [key]: read()[key] } : {}),
    set: async (values: Record<string, unknown>) => void Object.assign(read(), values),
    remove: async (keys: string | string[]) => {
      for (const k of [keys].flat()) delete read()[k];
    },
  };
}

beforeEach(() => {
  sync = {};
  local = {};
  vi.stubGlobal("chrome", { storage: { sync: area(() => sync), local: area(() => local) } });
});

describe("noticeForInstall", () => {
  it("welcomes a fresh install", () => {
    expect(noticeForInstall("install", undefined, "1.3.0")).toEqual({ id: "welcome", kind: "welcome" });
  });

  it("tells about an update to a new version", () => {
    expect(noticeForInstall("update", "1.2.0", "1.3.0")).toEqual({ id: "update:1.3.0", kind: "update", version: "1.3.0" });
  });

  it("says nothing when the same version is reloaded or Chrome itself updates", () => {
    expect(noticeForInstall("update", "1.3.0", "1.3.0")).toBeNull();
    expect(noticeForInstall("update", undefined, "1.3.0")).toBeNull();
    expect(noticeForInstall("chrome_update", undefined, "1.3.0")).toBeNull();
  });
});

describe("currentNotice", () => {
  it("keeps showing the waiting notice until it is dismissed", async () => {
    await rememberInstall("install", undefined, "1.3.0");
    expect(await currentNotice()).toEqual({ id: "welcome", kind: "welcome" });
    expect(await currentNotice()).toEqual({ id: "welcome", kind: "welcome" });
    await dismissNotice("welcome");
    expect(await currentNotice()).toBeNull();
    expect(local.notice).toBeUndefined();
  });

  it("hides a notice dismissed on another computer, through sync", async () => {
    sync.dismissedNotices = ["update:1.3.0"];
    await rememberInstall("update", "1.2.0", "1.3.0");
    expect(await currentNotice()).toBeNull();
    expect(local.notice).toBeUndefined();
  });

  it("lets a newer update replace the welcome that was never dismissed", async () => {
    await rememberInstall("install", undefined, "1.3.0");
    await rememberInstall("update", "1.3.0", "1.4.0");
    expect(await currentNotice()).toEqual({ id: "update:1.4.0", kind: "update", version: "1.4.0" });
  });

  it("drops what older versions left behind and ignores a broken stored notice", async () => {
    local.updatedTo = "1.2.0";
    await rememberInstall("update", "1.2.0", "1.3.0");
    expect(local.updatedTo).toBeUndefined();
    local.notice = { id: 5, kind: "party" };
    expect(await currentNotice()).toBeNull();
  });
});

describe("dismissNotice", () => {
  it("keeps the dismissed list short and free of repeats", async () => {
    for (let i = 0; i < 30; i++) await dismissNotice(`update:1.${i}.0`);
    await dismissNotice("update:1.29.0");
    const list = sync.dismissedNotices as string[];
    expect(list).toHaveLength(20);
    expect(list.at(-1)).toBe("update:1.29.0");
    expect(new Set(list).size).toBe(list.length);
  });

  it("ignores an id that is not a short string", async () => {
    await dismissNotice(42 as unknown as string);
    await dismissNotice("x".repeat(200));
    expect(sync.dismissedNotices).toBeUndefined();
  });

  it("leaves a different waiting notice alone", async () => {
    await rememberInstall("update", "1.2.0", "1.3.0");
    await dismissNotice("welcome");
    expect(await currentNotice()).toEqual({ id: "update:1.3.0", kind: "update", version: "1.3.0" });
  });
});
