import { describe, expect, it } from "vitest";
import { autostackHost, compileStackRules, foldByKey, foldIntoStacks, normalizeAutostackMin, normalizeAutostackSkip, normalizeStackRules, previewStack, stackOf } from "./history-stacks";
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

/**
 * Folds pages with the given rules and autostack (at least min pages from
 * one site, skipping the sites in skip), described like fold().
 */
function autofold(pages: Page[], min = 3, skip: string[] = [], rules = [DOCS]): string[] {
  return foldIntoStacks(pages, (p) => p.url, (p) => p.day, compileStackRules(rules), { min, skip: new Set(skip) }).map((f) =>
    f.kind === "item" ? f.item.url : `${f.name} ×${f.items.length}`,
  );
}

/**
 * Builds n pages on one site, with an optional day.
 */
function site(host: string, n: number, day?: string): Page[] {
  return Array.from({ length: n }, (_, i) => ({ url: `https://${host}/page-${i + 1}`, day }));
}

describe("autostack", () => {
  it("folds a site with enough pages into a stack named after it, where its first page was", () => {
    expect(autofold([{ url: "https://acme.test/" }, ...site("wiki.acme.test", 3)])).toEqual(["https://acme.test/", "wiki.acme.test ×3"]);
  });

  it("leaves a site with fewer pages as plain rows", () => {
    expect(autofold(site("wiki.acme.test", 2))).toEqual(["https://wiki.acme.test/page-1", "https://wiki.acme.test/page-2"]);
  });

  it("lets your own stacks take their pages first", () => {
    expect(autofold([...site("docs.acme.test", 3), ...site("docs.acme.test", 1)])).toEqual(["Docs ×4"]);
  });

  it("counts only the pages your stacks leave", () => {
    const pages = [...site("docs.acme.test", 2), { url: "https://github.com/acme/porter/pull/1" }, { url: "https://github.com/acme/porter/issues/2" }, { url: "https://github.com/acme/porter/issues/3" }];
    expect(autofold(pages, 3, [], [DOCS, PRS])).toEqual(["Docs ×2", "https://github.com/acme/porter/pull/1", "https://github.com/acme/porter/issues/2", "https://github.com/acme/porter/issues/3"]);
  });

  it("counts each day on its own", () => {
    expect(autofold([...site("wiki.acme.test", 3, "Today"), ...site("wiki.acme.test", 2, "Yesterday")])).toEqual([
      "wiki.acme.test ×3",
      "https://wiki.acme.test/page-1",
      "https://wiki.acme.test/page-2",
    ]);
  });

  it("keeps subdomains apart and ignores www.", () => {
    const pages = [...site("acme.test", 2), { url: "https://www.acme.test/x" }, ...site("shop.acme.test", 2)];
    expect(autofold(pages)).toEqual(["acme.test ×3", "https://shop.acme.test/page-1", "https://shop.acme.test/page-2"]);
  });

  it("never stacks a site you keep out", () => {
    expect(autofold(site("wiki.acme.test", 4), 3, ["wiki.acme.test"])).toHaveLength(4);
  });

  it("leaves pages without a web address alone", () => {
    expect(autofold([{ url: "file:///a" }, { url: "file:///b" }, { url: "file:///c" }])).toEqual(["file:///a", "file:///b", "file:///c"]);
  });

  it("changes nothing when autostack is off", () => {
    expect(fold(site("wiki.acme.test", 6), [])).toHaveLength(6);
  });
});

describe("autostackHost", () => {
  it("gives the host without www. for web pages only", () => {
    expect(autostackHost("https://www.Docs.Acme.test/a?b")).toBe("docs.acme.test");
    expect(autostackHost("http://localhost:8080/")).toBe("localhost");
    expect(autostackHost("chrome://settings")).toBeNull();
    expect(autostackHost("not a url")).toBeNull();
  });
});

describe("autostack settings", () => {
  it("keeps the page count between 2 and 50, 5 when missing", () => {
    expect([normalizeAutostackMin(1), normalizeAutostackMin(7.4), normalizeAutostackMin(99), normalizeAutostackMin("x")]).toEqual([2, 7, 50, 5]);
  });

  it("keeps the skipped sites as lower-case hosts, once each", () => {
    expect(normalizeAutostackSkip(["Wiki.acme.test", "www.wiki.acme.test", "", 3, "a b", "shop.acme.test"])).toEqual(["wiki.acme.test", "shop.acme.test"]);
    expect(normalizeAutostackSkip("wiki.acme.test")).toEqual([]);
  });

  it("starts off, at 5 pages, with no sites kept out", () => {
    const settings = normalizeSettings({});
    expect([settings.historyAutostack, settings.historyAutostackMin, settings.historyAutostackSkip]).toEqual([false, 5, []]);
  });
});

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
