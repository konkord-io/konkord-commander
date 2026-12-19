import { describe, expect, it } from "vitest";
import { installLabel } from "./install-label";

const CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

describe("installLabel", () => {
  it("names Chrome by default, also for browsers that present themselves as Chrome", () => {
    expect(installLabel({ userAgent: CHROME, brands: ["Google Chrome", "Chromium"] })).toBe("Add to Chrome");
    expect(installLabel({ userAgent: CHROME, brands: ["Chromium"] })).toBe("Add to Chrome");
  });
  it("names Edge from its brand or its user agent", () => {
    expect(installLabel({ userAgent: CHROME, brands: ["Microsoft Edge", "Chromium"] })).toBe("Add to Edge");
    expect(installLabel({ userAgent: CHROME + " Edg/140.0.0.0" })).toBe("Add to Edge");
  });
  it("names Opera and Brave", () => {
    expect(installLabel({ userAgent: CHROME + " OPR/120.0.0.0" })).toBe("Add to Opera");
    expect(installLabel({ userAgent: CHROME, brands: ["Brave", "Chromium"], isBrave: true })).toBe("Add to Brave");
  });
  it("tells Firefox and Safari visitors it is for Chrome", () => {
    expect(installLabel({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0" })).toBe("Get it for Chrome");
    expect(installLabel({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15" })).toBe("Get it for Chrome");
  });
});
