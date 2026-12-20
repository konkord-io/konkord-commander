import { describe, expect, it } from "vitest";
import { dashStep, pickRuns } from "./palette-outline";

describe("pickRuns", () => {
  it("joins rows that touch and splits at a gap", () => {
    const boxes = [
      { top: 0, bottom: 54 },
      { top: 54, bottom: 108 },
      { top: 108.5, bottom: 162 },
      { top: 200, bottom: 254 },
    ];
    expect(pickRuns(boxes)).toEqual([
      [0, 2],
      [3, 3],
    ]);
  });

  it("joins rows with the 2px row gap between them, but not across a stack's gap", () => {
    const boxes = [
      { top: 0, bottom: 54 },
      { top: 56, bottom: 110 },
      { top: 112, bottom: 166 },
      { top: 174, bottom: 228 },
    ];
    expect(pickRuns(boxes)).toEqual([
      [0, 2],
      [3, 3],
    ]);
  });

  it("is empty with nothing picked", () => {
    expect(pickRuns([])).toEqual([]);
  });
});

describe("dashStep", () => {
  it("fits a whole number of dots around the outline, close to the step", () => {
    const step = dashStep(660, 214, 9.25);
    const r = 9.25;
    const perimeter = 2 * (660 + 214 - 4 * r) + 2 * Math.PI * r;
    expect(Math.abs(perimeter / step - Math.round(perimeter / step))).toBeLessThan(1e-9);
    expect(step).toBeGreaterThan(7.5);
    expect(step).toBeLessThan(8.5);
  });

  it("keeps at least one dot on a tiny outline", () => {
    expect(dashStep(2, 2, 10)).toBeGreaterThan(0);
  });
});
