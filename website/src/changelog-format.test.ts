import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs script without types
import { dropUnreleased, formatChangelog } from "../scripts/changelog-format.mjs";
// @ts-expect-error plain .mjs script without types
import { compareVersions } from "../scripts/live-version.mjs";

const format = formatChangelog as (text: string) => string;

describe("formatChangelog", () => {
  it("anchors Release Please headings with a compare link", () => {
    const text = "# Changelog\n\n## [1.1.0](https://github.com/o/r/compare/v1.0.0...v1.1.0) (2026-12-20)\n\n### Features\n\n* a thing\n";
    const out = format(text);
    expect(out).toContain("## [1.1.0](https://github.com/o/r/compare/v1.0.0...v1.1.0) (2026-12-20) {#v1.1.0}");
    expect(out).toContain("### Features\n\n* a thing");
    expect(out).not.toContain("# Changelog");
  });

  it("anchors Release Please headings without a link", () => {
    expect(format("## 1.2.0 (2026-12-21)\n")).toBe("## 1.2.0 (2026-12-21) {#v1.2.0}\n");
  });

  it("anchors hand-written headings and leaves them otherwise unchanged", () => {
    expect(format("## 1.0.0 — 2026-12-09\n")).toBe("## 1.0.0 — 2026-12-09 {#v1.0.0}\n");
  });

  it("does not anchor sub-headings and removes draft markers", () => {
    const out = format("<!-- draft: edit -->\n\n## 1.0.0 — x\n\n### Fixed\n");
    expect(out).not.toContain("draft");
    expect(out).toContain("### Fixed\n");
    expect(out.match(/\{#v/g)).toHaveLength(1);
  });
});

describe("dropUnreleased", () => {
  const drop = (text: string, live: string) => (dropUnreleased as (t: string, l: string, c: unknown) => string)(text, live, compareVersions);
  const text = "# Changelog\n\nIntro.\n\n## [1.2.0](https://x/compare) (2026-12-20)\n\n* new\n\n## [1.1.2](https://x/compare) (2026-12-20)\n\n* old\n\n## 1.0.0 — 2026-12-09\n\n* first\n";

  it("leaves out versions newer than the one the store serves", () => {
    const out = drop(text, "1.1.2");
    expect(out).not.toContain("1.2.0");
    expect(out).not.toContain("* new");
    expect(out).toContain("Intro.");
    expect(out).toContain("## [1.1.2]");
    expect(out).toContain("## 1.0.0");
  });

  it("keeps everything once the newest version is served", () => {
    expect(drop(text, "1.2.0")).toBe(text);
  });
});
