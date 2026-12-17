export const HISTORY_DAYS = 30;
export const HISTORY_POOL_SIZE = 5000;
export const MAX_HISTORY_EXCLUDES = 50;
export const MAX_EXCLUDE_LENGTH = 500;
/**
 * Writes a page's address as an exclude filter that matches it: the URL
 * without http(s):// and "www.", with every character that means something
 * in a regular expression escaped, ready to be shortened to a pattern.
 */
export function excludePatternFor(url: string): string {
  return url
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const EXCLUDE_EXAMPLE = "github\\.com/[^/]+/[^/]+/pull/";

export interface ExcludeLine {
  line: number;
  source: string;
  regex: RegExp | null;
  error: string | null;
}

/**
 * Splits the editor text into filters: one regular expression per line,
 * trimmed, with blank lines dropped, capped in number and length so the
 * synced settings stay small.
 */
export function splitExcludes(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim().slice(0, MAX_EXCLUDE_LENGTH))
    .filter(Boolean)
    .slice(0, MAX_HISTORY_EXCLUDES);
}

/**
 * Compiles each filter as a case-insensitive regular expression, keeping
 * its line number and, for one that does not compile, the error message to
 * show next to it.
 */
export function compileExcludes(sources: string[]): ExcludeLine[] {
  return sources.map((source, i) => {
    try {
      return { line: i + 1, source, regex: new RegExp(source, "i"), error: null };
    } catch (e) {
      return { line: i + 1, source, regex: null, error: e instanceof Error ? e.message : String(e) };
    }
  });
}

/**
 * Builds the test /history applies to every page: true when any valid
 * filter matches the URL. Invalid filters are skipped, so a typo never
 * breaks the search.
 */
export function excludeTest(sources: string[]): (url: string) => boolean {
  const regexes = compileExcludes(sources)
    .map((c) => c.regex)
    .filter((r): r is RegExp => r !== null);
  if (regexes.length === 0) return () => false;
  return (url) => regexes.some((r) => r.test(url));
}
