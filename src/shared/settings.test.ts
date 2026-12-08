import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, normalizeSettings } from "./settings";

describe("normalizeSettings", () => {
  it("returns the defaults for nothing stored", () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps valid values", () => {
    const s = { theme: "dark", accent: "green", density: "compact", showUrl: false, showFolder: false };
    expect(normalizeSettings(s)).toEqual(s);
  });

  it("replaces invalid or missing fields with defaults", () => {
    expect(normalizeSettings({ theme: "neon", accent: 3, showUrl: "no" })).toEqual(DEFAULT_SETTINGS);
  });
});
