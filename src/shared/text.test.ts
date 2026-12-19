import { describe, expect, it } from "vitest";
import { quantity, timeAgo } from "./text";

it("writes a count with the singular or plural word", () => {
  expect(quantity(1, "page")).toBe("1 page");
  expect(quantity(0, "page")).toBe("0 pages");
  expect(quantity(3, "match", "matches")).toBe("3 matches");
});

describe("timeAgo", () => {
  it("words how long ago in minutes, hours and days", () => {
    const now = 10_000_000_000;
    expect(timeAgo(now - 20_000, now)).toBe("just now");
    expect(timeAgo(now - 2 * 60_000, now)).toBe("2 min ago");
    expect(timeAgo(now - 3 * 3_600_000, now)).toBe("3 h ago");
    expect(timeAgo(now - 24 * 3_600_000, now)).toBe("1 day ago");
    expect(timeAgo(now - 4 * 86_400_000, now)).toBe("4 days ago");
  });
});
