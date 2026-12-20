import { describe, expect, it } from "vitest";
import { frameUrl, isFrameMode } from "./messaging";

describe("frameUrl", () => {
  it("marks the palette page as the overlay frame", () => {
    const url = new URL(frameUrl("chrome-extension://abc/palette.html", undefined));
    expect(url.pathname).toBe("/palette.html");
    expect(isFrameMode(url.search)).toBe(true);
    expect(url.searchParams.has("q")).toBe(false);
  });

  it("carries a handed-over query", () => {
    const url = new URL(frameUrl("chrome-extension://abc/palette.html", "/tabs "));
    expect(url.searchParams.get("q")).toBe("/tabs ");
  });
});

describe("isFrameMode", () => {
  it("is false for the fallback window's address", () => {
    expect(isFrameMode("?tabId=4&q=%2Ftabs")).toBe(false);
    expect(isFrameMode("")).toBe(false);
  });
});
