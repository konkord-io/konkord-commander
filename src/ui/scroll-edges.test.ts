import { describe, expect, it } from "vitest";
import { scrollEdges } from "./scroll-edges";

describe("scrollEdges", () => {
  it("has no hidden rows when everything fits", () => {
    expect(scrollEdges(0, 400, 400)).toEqual({ up: false, down: false });
  });

  it("has rows below at the top of a long list", () => {
    expect(scrollEdges(0, 400, 900)).toEqual({ up: false, down: true });
  });

  it("has rows on both sides in the middle", () => {
    expect(scrollEdges(200, 400, 900)).toEqual({ up: true, down: true });
  });

  it("has rows above at the end, ignoring fractional pixels", () => {
    expect(scrollEdges(499.5, 400, 900)).toEqual({ up: true, down: false });
  });
});
