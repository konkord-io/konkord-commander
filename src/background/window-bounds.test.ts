import { describe, expect, it } from "vitest";
import { fallbackWindowBounds } from "./window-bounds";

describe("fallbackWindowBounds", () => {
  it("is 80% of the browser window tall, a tenth of the way down and centred", () => {
    expect(fallbackWindowBounds({ left: 100, top: 50, width: 1600, height: 1000 }, 720)).toEqual({ left: 540, top: 150, height: 800 });
  });

  it("is at least 360px tall, but never taller than 90% of a small window less 8px", () => {
    expect(fallbackWindowBounds({ left: 0, top: 0, width: 800, height: 420 }, 720).height).toBe(360);
    expect(fallbackWindowBounds({ left: 0, top: 0, width: 800, height: 380 }, 720).height).toBe(334);
  });

  it("is 480px tall and left to Chrome to place without a browser window", () => {
    expect(fallbackWindowBounds(null, 720)).toEqual({ height: 480 });
  });
});
