import { expect, it } from "vitest";
import { quantity } from "./text";

it("writes a count with the singular or plural word", () => {
  expect(quantity(1, "page")).toBe("1 page");
  expect(quantity(0, "page")).toBe("0 pages");
  expect(quantity(3, "match", "matches")).toBe("3 matches");
});
