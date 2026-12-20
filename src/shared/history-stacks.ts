export const MAX_HISTORY_STACKS = 30;
export const MAX_STACK_NAME = 60;
export const MAX_STACK_PATTERN = 500;
export const STACK_EXAMPLE_PATTERN = "github\\.com/([^/]+/[^/]+)/pull/";
export const STACK_EXAMPLE_PREFIX = "github.com/acme/porter/pull/";
export const STACK_MATCHES = ["prefix", "regex"] as const;
export const HISTORY_STACK_MODES = ["always", "several", "never"] as const;
export const STACK_FOLD_MIN = 4;
export const AUTOSTACK_MIN = 2;
export const AUTOSTACK_MAX = 50;
export const AUTOSTACK_DEFAULT_MIN = 5;
export const MAX_AUTOSTACK_SKIP = 100;
export const AUTOSTACK_KEY = "auto:";

export interface Autostack {
  min: number;
  skip: ReadonlySet<string>;
}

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
 * Gives the site an autostack gathers a page under: its host name without
 * "www.", such as "docs.acme.test", for web pages only (http and https).
 * Returns null for anything else, such as a file or a chrome:// page.
 */
export function autostackHost(url: string): string | null {
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol !== "http:" && protocol !== "https:") return null;
    return hostname.toLowerCase().replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

/**
 * Keeps the list of sites that are never autostacked tidy: host names in
 * lower case without "www.", once each, at most 100, dropping anything a
 * stale or hand-edited value might hold that is not a host name.
 */
export function normalizeAutostackSkip(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const hosts = value
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim().toLowerCase().replace(/^www\./, ""))
    .filter((v) => /^[a-z0-9.-]+(:\d+)?$/.test(v) && v.length <= 253);
  return [...new Set(hosts)].slice(0, MAX_AUTOSTACK_SKIP);
}

/**
 * Clamps the number of pages a site needs before it autostacks to 2–50,
 * rounding it to a whole number, or gives the default, 5.
 */
export function normalizeAutostackMin(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return AUTOSTACK_DEFAULT_MIN;
  return Math.min(AUTOSTACK_MAX, Math.max(AUTOSTACK_MIN, Math.round(value)));
}

/**
 * Folds an ordered list of pages into stacks. Pages that match a stack
 * rule join that stack, which takes the place of its first page, so the
 * list keeps its order (newest first, or best match first). Pages in
 * different groups (days) never share a stack. A stack with a single page
 * is left as a plain page.
 *
 * With auto, pages that match no rule are counted per group and site (see
 * autostackHost), and a site with at least auto.min pages in a group folds
 * into a stack named after it, such as "docs.acme.test", unless the site is
 * in auto.skip. The rest stay as they are.
 */
export function foldIntoStacks<T>(
  entries: T[],
  urlOf: (entry: T) => string,
  groupOf: (entry: T) => string | undefined,
  rules: CompiledStackRule[],
  auto?: Autostack | null,
): Folded<T>[] {
  const ruled = entries.map((entry) => (rules.length ? stackOf(urlOf(entry), rules) : null));
  const autoKeys = entries.map((entry, i) => {
    if (!auto || ruled[i]) return null;
    const host = autostackHost(urlOf(entry));
    return host && !auto.skip.has(host) ? host : null;
  });
  const counts = new Map<string, number>();
  entries.forEach((entry, i) => {
    const host = autoKeys[i];
    if (!host) return;
    const key = `${groupOf(entry) ?? ""}|${host}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  const out: Folded<T>[] = [];
  const stacks = new Map<string, { kind: "stack"; key: string; name: string; items: T[] }>();
  for (const [i, entry] of entries.entries()) {
    const host = autoKeys[i];
    const autoStack =
      host && auto && (counts.get(`${groupOf(entry) ?? ""}|${host}`) ?? 0) >= auto.min ? { key: `${AUTOSTACK_KEY}${host}`, name: host } : null;
    const stack = ruled[i] ?? autoStack;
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
