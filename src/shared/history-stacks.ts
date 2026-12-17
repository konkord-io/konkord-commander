export const MAX_HISTORY_STACKS = 30;
export const MAX_STACK_NAME = 60;
export const MAX_STACK_PATTERN = 500;
export const STACK_EXAMPLE_NAME = "Pull requests";
export const STACK_EXAMPLE_PATTERN = "github\\.com/([^/]+/[^/]+)/pull/";

export interface StackRule {
  name: string;
  pattern: string;
}

export interface CompiledStackRule {
  name: string;
  regex: RegExp | null;
  error: string | null;
}

export type Folded<T> = { kind: "item"; item: T } | { kind: "stack"; key: string; name: string; items: T[] };

/**
 * Keeps the /history stack rules a short list of named patterns: trims
 * names and patterns, drops rules without a pattern, names a nameless rule
 * "Stack", and drops anything else a stale or hand-edited value might hold.
 */
export function normalizeStackRules(value: unknown): StackRule[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is Record<string, unknown> => !!v && typeof v === "object")
    .map((v) => ({
      name: (typeof v.name === "string" ? v.name.trim().slice(0, MAX_STACK_NAME) : "") || "Stack",
      pattern: typeof v.pattern === "string" ? v.pattern.trim().slice(0, MAX_STACK_PATTERN) : "",
    }))
    .filter((r) => r.pattern)
    .slice(0, MAX_HISTORY_STACKS);
}

/**
 * Compiles each stack rule's pattern as a case-insensitive regular
 * expression, keeping the browser's error message for one that does not
 * compile, so the settings page can show it and /history can skip it.
 */
export function compileStackRules(rules: StackRule[]): CompiledStackRule[] {
  return rules.map((rule) => {
    try {
      return { name: rule.name, regex: new RegExp(rule.pattern, "i"), error: null };
    } catch (e) {
      return { name: rule.name, regex: null, error: e instanceof Error ? e.message : String(e) };
    }
  });
}

/**
 * Finds the stack a URL belongs to: the first valid rule that matches it.
 * When the rule's pattern has a capture group, each captured value is its
 * own stack, named after the rule and the value (such as "Pull requests ·
 * acme/porter"). Returns null when no rule matches.
 */
export function stackOf(url: string, rules: CompiledStackRule[]): { key: string; name: string } | null {
  for (let i = 0; i < rules.length; i++) {
    const { regex, name } = rules[i];
    const match = regex?.exec(url);
    if (!match) continue;
    const part = match[1];
    return part ? { key: `${i}:${part.toLowerCase()}`, name: `${name} · ${part}` } : { key: `${i}:`, name };
  }
  return null;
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
