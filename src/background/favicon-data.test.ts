import { describe, expect, it } from "vitest";
import { bytesToDataUrl, isOwnFaviconUrl } from "./favicon-data";

const ORIGIN = "chrome-extension://abcdefghijklmnop";

describe("favicon data URLs", () => {
  it("accepts only the extension's own _favicon endpoint", () => {
    expect(isOwnFaviconUrl(`${ORIGIN}/_favicon/?pageUrl=https%3A%2F%2Fexample.com&size=32`, ORIGIN)).toBe(true);
    expect(isOwnFaviconUrl("chrome-extension://otherextensionid/_favicon/?pageUrl=x", ORIGIN)).toBe(false);
    expect(isOwnFaviconUrl(`${ORIGIN}/options.html`, ORIGIN)).toBe(false);
    expect(isOwnFaviconUrl(`${ORIGIN}/_favicon/../options.html`, ORIGIN)).toBe(false);
    expect(isOwnFaviconUrl("https://example.com/_favicon/", ORIGIN)).toBe(false);
    expect(isOwnFaviconUrl("not a url", ORIGIN)).toBe(false);
  });

  it("encodes bytes as base64 with the content type", () => {
    expect(bytesToDataUrl(new Uint8Array([104, 105]), "image/png")).toBe("data:image/png;base64,aGk=");
    expect(bytesToDataUrl(new Uint8Array([104, 105]), "")).toBe("data:image/png;base64,aGk=");
  });

  it("encodes icons larger than one chunk", () => {
    const bytes = new Uint8Array(0x8000 * 2 + 5).fill(65);
    const url = bytesToDataUrl(bytes, "image/png");
    expect(atob(url.slice("data:image/png;base64,".length)).length).toBe(bytes.length);
  });
});
