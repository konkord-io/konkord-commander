export const MAX_HISTORY_STACKS = 30;
export const MAX_STACK_NAME = 60;
export const MAX_STACK_PATTERN = 500;
export const STACK_EXAMPLE_NAME = "Pull requests";
export const STACK_EXAMPLE_PATTERN = "github\\.com/([^/]+/[^/]+)/pull/";
export const STACK_EXAMPLE_PREFIX = "github.com/acme/porter/pull/";
export const STACK_MATCHES = ["prefix", "regex"] as const;
export const HISTORY_STACK_MODES = ["always", "several", "never"] as const;
export const STACK_FOLD_MIN = 4;

export type StackMatch = (typeof STACK_MATCHES)[number];
export type HistoryStackMode = (typeof HISTORY_STACK_MODES)[number];

export interface StackRule {
  name: string;
  pattern: string;
  match: StackMatch;
}

export interface CompiledStackRule {
  name: string;
  matcher: ((url: string) => { part?: string } | null) | null;
  error: string | null;
}

/**
 * Reduces a URL or the start of one to what "Start of URL" compares:
 * lower case, without http:// or https:// and without a leading "www.".
 */
export function prefixForm(url: string): string {
  return url.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "");
}

export type Folded<T> = { kind: "item"; item: T } | { kind: "stack"; key: string; name: string; items: T[] };

/**
 * Keeps the /history stack rules a short list of named patterns: trims
 * names and patterns, drops rules without a pattern, names a nameless rule
 * "Stack", reads a rule without a match type as a regular expression (as
 * the first stacks were), and drops anything else a stale or hand-edited
 * value might hold.
 */
export function normalizeStackRules(value: unknown): StackRule[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is Record<string, unknown> => !!v && typeof v === "object")
    .map((v) => ({
      name: (typeof v.name === "string" ? v.name.trim().slice(0, MAX_STACK_NAME) : "") || "Stack",
      pattern: typeof v.pattern === "string" ? v.pattern.trim().slice(0, MAX_STACK_PATTERN) : "",
      match: v.match === "prefix" ? ("prefix" as const) : ("regex" as const),
    }))
    .filter((r) => r.pattern)
    .slice(0, MAX_HISTORY_STACKS);
}

/**
 * Turns each stack rule into a matcher for URLs. "Start of URL" matches
 * URLs that begin with the pattern, ignoring case, http(s):// and "www.".
 * A regular expression matches anywhere, ignoring case, and its first
 * group, if any, names the stack's part. A rule without a pattern matches
 * nothing; a regular expression that does not compile keeps the browser's
 * error message, so the settings page can show it and /history can skip it.
 */
export function compileStackRules(rules: StackRule[]): CompiledStackRule[] {
  return rules.map((rule) => {
    const pattern = rule.pattern.trim();
    if (!pattern) return { name: rule.name, matcher: null, error: null };
    if (rule.match === "prefix") {
      const start = prefixForm(pattern);
      return { name: rule.name, matcher: (url) => (prefixForm(url).startsWith(start) ? {} : null), error: null };
    }
    try {
      const regex = new RegExp(pattern, "i");
      return {
        name: rule.name,
        matcher: (url) => {
          const m = regex.exec(url);
          return m ? { part: m[1] } : null;
        },
        error: null,
      };
    } catch (e) {
      return { name: rule.name, matcher: null, error: e instanceof Error ? e.message : String(e) };
    }
  });
}

/**
 * Finds the stack a URL belongs to: the first valid rule that matches it.
 * When a regular expression has a capture group, each captured value is its
 * own stack, named after the rule and the value (such as "Pull requests ·
 * acme/porter"). Returns null when no rule matches.
 */
export function stackOf(url: string, rules: CompiledStackRule[]): { key: string; name: string } | null {
  for (let i = 0; i < rules.length; i++) {
    const { matcher, name } = rules[i];
    const match = matcher?.(url);
    if (!match) continue;
    const part = match.part;
    return part ? { key: `${i}:${part.toLowerCase()}`, name: `${name} · ${part}` } : { key: `${i}:`, name };
  }
  return null;
}

/**
 * Folds an ordered list by a key, such as the tab group a tab is in: the
 * entries with the same key gather into one stack, placed where the first
 * of them was. Entries without a key (null) stay as they are. Unlike
 * history stacks, a stack of one entry is kept, since a group of one is
 * still a group.
 */
export function foldByKey<T>(entries: T[], keyOf: (entry: T) => string | null): ({ kind: "item"; item: T } | { kind: "stack"; key: string; items: T[] })[] {
  const out: ({ kind: "item"; item: T } | { kind: "stack"; key: string; items: T[] })[] = [];
  const stacks = new Map<string, { kind: "stack"; key: string; items: T[] }>();
  for (const entry of entries) {
    const key = keyOf(entry);
    if (key === null) {
      out.push({ kind: "item", item: entry });
      continue;
    }
    const existing = stacks.get(key);
    if (existing) {
      existing.items.push(entry);
      continue;
    }
    const created = { kind: "stack" as const, key, items: [entry] };
    stacks.set(key, created);
    out.push(created);
  }
  return out;
}

/**
 * Folds an ordered list of pages into stacks. Pages that match a stack
 * rule join that stack, which takes the place of its first page, so the
 * list keeps its order (newest first, or best match first). Pages in
 * different groups (days) never share a stack. A stack with a single page
 * is left as a plain page, and pages that match no rule stay as they are.
 */
export function foldIntoStacks<T>(
  entries: T[],
  urlOf: (entry: T) => string,
  groupOf: (entry: T) => string | undefined,
  rules: CompiledStackRule[],
): Folded<T>[] {
  const out: Folded<T>[] = [];
  const stacks = new Map<string, { kind: "stack"; key: string; name: string; items: T[] }>();
  for (const entry of entries) {
    const stack = rules.length ? stackOf(urlOf(entry), rules) : null;
    if (!stack) {
      out.push({ kind: "item", item: entry });
      continue;
    }
    const key = `${groupOf(entry) ?? ""}|${stack.key}`;
    const existing = stacks.get(key);
    if (existing) {
      existing.items.push(entry);
      continue;
    }
    const created = { kind: "stack" as const, key, name: stack.name, items: [entry] };
    stacks.set(key, created);
    out.push(created);
  }
  return out.map((f) => (f.kind === "stack" && f.items.length === 1 ? { kind: "item", item: f.items[0] } : f));
}

export interface StackPreview {
  examples: { text: string; start: number; end: number }[];
  pages: number;
  stacks: number;
  error: string | null;
}

/**
 * Shows what one stack rule would gather from the given addresses: up to
 * a few example addresses with the matching part marked, how many pages
 * match, into how many stacks (more than one when a regular expression has
 * a group), or the browser's error for a pattern that does not compile.
 * "Start of URL" examples are shown the way that match compares them,
 * without http(s):// and "www.".
 */
export function previewStack(rule: StackRule, urls: string[], limit = 3): StackPreview {
  const [compiled] = compileStackRules([rule]);
  const preview: StackPreview = { examples: [], pages: 0, stacks: 0, error: compiled.error };
  if (!compiled.matcher) return preview;
  const keys = new Set<string>();
  const regex = rule.match === "regex" ? new RegExp(rule.pattern.trim(), "i") : null;
  const start = prefixForm(rule.pattern);
  for (const url of urls) {
    const stack = stackOf(url, [compiled]);
    if (!stack) continue;
    preview.pages += 1;
    keys.add(stack.key);
    if (preview.examples.length >= limit) continue;
    if (regex) {
      const m = regex.exec(url);
      preview.examples.push({ text: url, start: m?.index ?? 0, end: (m?.index ?? 0) + (m?.[0].length ?? 0) });
    } else {
      preview.examples.push({ text: prefixForm(url), start: 0, end: start.length });
    }
  }
  preview.stacks = keys.size;
  return preview;
}
