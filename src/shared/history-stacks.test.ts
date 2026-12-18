import { describe, expect, it } from "vitest";
import { compileStackRules, foldByKey, foldIntoStacks, normalizeStackRules, previewStack, stackOf } from "./history-stacks";
import { normalizeSettings } from "./settings";

const PRS = { name: "Pull requests", pattern: "github\\.com/([^/]+/[^/]+)/pull/", match: "regex" as const };
const DOCS = { name: "Docs", pattern: "docs\\.acme\\.test/", match: "regex" as const };

type Page = { url: string; day?: string };

/**
 * Folds pages with the given rules and describes the outcome as short
 * strings, a stack as "name ×count", to keep the expectations readable.
 */
function fold(pages: Page[], rules = [PRS, DOCS]): string[] {
  return foldIntoStacks(pages, (p) => p.url, (p) => p.day, compileStackRules(rules)).map((f) =>
    f.kind === "item" ? f.item.url : `${f.name} ×${f.items.length}`,
  );
}

describe("stackOf", () => {
  it("names a stack after the rule and the captured part of the URL", () => {
    const rules = compileStackRules([PRS]);
    expect(stackOf("https://github.com/acme/porter/pull/12", rules)?.name).toBe("Pull requests · acme/porter");
    expect(stackOf("https://github.com/acme/porter/issues/3", rules)).toBeNull();
  });

  it("makes one stack for a rule without a capture group", () => {
    const rules = compileStackRules([DOCS]);
    expect(stackOf("https://docs.acme.test/a", rules)).toEqual(stackOf("https://docs.acme.test/b", rules));
  });

  it("puts a page in the first rule that matches it", () => {
    const rules = compileStackRules([{ name: "All acme", pattern: "acme", match: "regex" }, PRS]);
    expect(stackOf("https://github.com/acme/porter/pull/1", rules)?.name).toBe("All acme");
  });

  it("skips rules that do not compile", () => {
    const rules = compileStackRules([{ name: "Broken", pattern: "(", match: "regex" }, DOCS]);
    expect(rules[0].error).toBeTruthy();
    expect(stackOf("https://docs.acme.test/a", rules)?.name).toBe("Docs");
  });
});

describe("Start of URL", () => {
  const rules = compileStackRules([{ name: "Porter PRs", pattern: "https://github.com/acme/porter/pull/", match: "prefix" }]);

  it("matches URLs that begin with the pattern, ignoring case, scheme and www", () => {
    expect(stackOf("https://github.com/acme/porter/pull/12", rules)?.name).toBe("Porter PRs");
    expect(stackOf("http://www.GitHub.com/acme/porter/pull/3/files", rules)?.name).toBe("Porter PRs");
  });

  it("matches a pattern written without https://", () => {
    const bare = compileStackRules([{ name: "Porter", pattern: "github.com/acme/porter", match: "prefix" }]);
    expect(stackOf("https://github.com/acme/porter/issues", bare)?.name).toBe("Porter");
  });

  it("does not match the pattern in the middle of a URL", () => {
    expect(stackOf("https://example.test/?u=https://github.com/acme/porter/pull/1", rules)).toBeNull();
    expect(stackOf("https://github.com/acme/porter/issues/1", rules)).toBeNull();
  });

  it("takes regex characters literally", () => {
    const dots = compileStackRules([{ name: "Dots", pattern: "a.b/", match: "prefix" }]);
    expect(stackOf("https://axb/", dots)).toBeNull();
    expect(stackOf("https://a.b/x", dots)?.name).toBe("Dots");
  });
});

describe("foldIntoStacks", () => {
  it("folds matching pages into a stack where its first page was", () => {
    expect(
      fold([
        { url: "https://acme.test/" },
        { url: "https://github.com/acme/porter/pull/2" },
        { url: "https://docs.acme.test/a" },
        { url: "https://github.com/acme/porter/pull/1" },
        { url: "https://docs.acme.test/b" },
      ]),
    ).toEqual(["https://acme.test/", "Pull requests · acme/porter ×2", "Docs ×2"]);
  });

  it("makes one stack per captured repo", () => {
    expect(
      fold([
        { url: "https://github.com/acme/porter/pull/2" },
        { url: "https://github.com/acme/api/pull/9" },
        { url: "https://github.com/acme/porter/pull/1" },
        { url: "https://github.com/acme/api/pull/8" },
      ]),
    ).toEqual(["Pull requests · acme/porter ×2", "Pull requests · acme/api ×2"]);
  });

  it("keeps the repos of one rule apart whatever their case", () => {
    expect(fold([{ url: "https://github.com/Acme/Porter/pull/2" }, { url: "https://github.com/acme/porter/pull/1" }])).toEqual([
      "Pull requests · Acme/Porter ×2",
    ]);
  });

  it("makes a stack per day", () => {
    expect(
      fold([
        { url: "https://docs.acme.test/a", day: "Today" },
        { url: "https://docs.acme.test/b", day: "Today" },
        { url: "https://docs.acme.test/c", day: "Yesterday" },
        { url: "https://docs.acme.test/d", day: "Yesterday" },
      ]),
    ).toEqual(["Docs ×2", "Docs ×2"]);
  });

  it("leaves a stack of one page as a plain page", () => {
    expect(fold([{ url: "https://docs.acme.test/a" }, { url: "https://acme.test/" }])).toEqual([
      "https://docs.acme.test/a",
      "https://acme.test/",
    ]);
  });

  it("changes nothing without rules", () => {
    expect(fold([{ url: "https://docs.acme.test/a" }, { url: "https://docs.acme.test/b" }], [])).toEqual([
      "https://docs.acme.test/a",
      "https://docs.acme.test/b",
    ]);
  });
});

describe("normalizeStackRules", () => {
  it("trims, names nameless rules and drops rules without a pattern", () => {
    expect(
      normalizeStackRules([{ name: " PRs ", pattern: " pull/ " }, { name: "", pattern: "docs" }, { name: "Empty", pattern: " " }, "junk", null]),
    ).toEqual([
      { name: "PRs", pattern: "pull/", match: "regex" },
      { name: "Stack", pattern: "docs", match: "regex" },
    ]);
  });

  it("is what settings keep for historyStacks", () => {
    expect(normalizeSettings({ historyStacks: "nope" }).historyStacks).toEqual([]);
    expect(normalizeSettings({}).historyStackMode).toBe("always");
    expect(normalizeSettings({ historyStackMode: "several" }).historyStackMode).toBe("several");
    expect(normalizeSettings({ historyStackMode: "sometimes" }).historyStackMode).toBe("always");
    expect(normalizeSettings({ historyStacks: [PRS] }).historyStacks).toEqual([PRS]);
    expect(normalizeSettings({ historyStacks: [{ name: "A", pattern: "a.test/", match: "prefix" }] }).historyStacks[0].match).toBe("prefix");
  });
});

describe("foldByKey", () => {
  it("gathers entries with the same key where the first one was, keeping single ones", () => {
    const tabs = [
      { t: "a", g: null },
      { t: "b", g: "1" },
      { t: "c", g: "2" },
      { t: "d", g: "1" },
    ];
    expect(foldByKey(tabs, (x) => x.g).map((f) => (f.kind === "item" ? f.item.t : `${f.key}:${f.items.map((x) => x.t).join("")}`))).toEqual([
      "a",
      "1:bd",
      "2:c",
    ]);
  });
});

describe("previewStack", () => {
  const urls = [
    "https://github.com/acme/porter/pull/1",
    "https://github.com/acme/porter/pull/2",
    "https://github.com/acme/web/pull/7",
    "https://www.acme.test/docs",
  ];

  it("shows a start-of-URL rule's pages the way it compares them, with the start marked", () => {
    const preview = previewStack({ name: "Porter", pattern: "github.com/acme/porter/pull/", match: "prefix" }, urls);
    expect(preview.pages).toBe(2);
    expect(preview.stacks).toBe(1);
    expect(preview.examples[0]).toEqual({ text: "github.com/acme/porter/pull/1", start: 0, end: "github.com/acme/porter/pull/".length });
  });

  it("counts one stack per group value and marks the match in the address", () => {
    const preview = previewStack(PRS, urls, 1);
    expect(preview.pages).toBe(3);
    expect(preview.stacks).toBe(2);
    expect(preview.examples).toHaveLength(1);
    const [first] = preview.examples;
    expect(first.text.slice(first.start, first.end)).toBe("github.com/acme/porter/pull/");
  });

  it("gives the browser's error for a pattern that does not compile", () => {
    const preview = previewStack({ name: "Broken", pattern: "(", match: "regex" }, urls);
    expect(preview.error).toBeTruthy();
    expect(preview.pages).toBe(0);
  });
});
