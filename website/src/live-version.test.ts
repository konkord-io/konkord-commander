import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs script without types
import { compareVersions, parseServedVersion } from "../scripts/live-version.mjs";

const parse = parseServedVersion as (xml: string) => string | null;
const compare = compareVersions as (a: string, b: string) => number;

describe("parseServedVersion", () => {
  it("reads the served version from an update check answer, not the XML version", () => {
    const xml = '<?xml version="1.0" encoding="UTF-8"?><gupdate protocol="2.0"><app appid="x" status="ok"><updatecheck codebase="https://x/a.crx" fp="1.ab" hash_sha256="cd" size="5" status="ok" version="1.1.2"/></app></gupdate>';
    expect(parse(xml)).toBe("1.1.2");
  });

  it("is null when the answer names no version", () => {
    expect(parse('<?xml version="1.0"?><gupdate><app appid="x" status="error-unknownApplication"/></gupdate>')).toBeNull();
  });
});

describe("compareVersions", () => {
  it("orders versions part by part, as numbers", () => {
    expect(compare("1.10.0", "1.9.9")).toBeGreaterThan(0);
    expect(compare("1.1.2", "1.2.0")).toBeLessThan(0);
    expect(compare("1.2", "1.2.0")).toBe(0);
  });
});
