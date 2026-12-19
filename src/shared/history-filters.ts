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
  return escapeRegex(url.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, ""));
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

const ANY_QUERY = "(?:[?#]|$)";

/**
 * Reads a filter back as plain text when it is only an escaped address,
 * such as google\.no/ for google.no/, or returns null when it uses any
 * regular-expression syntax.
 */
function literalOf(pattern: string): string | null {
  if (!/^(?:[^\\.*+?^${}()|[\]]|\\[.*+?^${}()|[\]\\/-])+$/.test(pattern)) return null;
  return pattern.replace(/\\(.)/g, "$1");
}

/**
 * Describes a hide filter in words for the settings list: "Everything on
 * google.no" for a whole site, "Every acme.test/search page, any query"
 * for a page with any query, "Addresses containing …" for another plain
 * address, and null for a real regular expression, which is shown as is.
 */
export function describeExclude(pattern: string): string | null {
  if (pattern.endsWith(ANY_QUERY)) {
    const page = literalOf(pattern.slice(0, -ANY_QUERY.length));
    if (page) return `Every ${page} page, any query`;
  }
  const literal = literalOf(pattern);
  if (!literal) return null;
  if (/^[^/]+\/$/.test(literal)) return `Everything on ${literal.slice(0, -1)}`;
  return `Addresses containing ${literal}`;
}

export interface HideChoice {
  label: string;
  pattern: string;
}

/**
 * Reads a web page's address, or returns null for anything that is not an
 * http(s) URL, such as chrome:// pages or text that is not a URL.
 */
function webUrl(url: string): URL | null {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) ? u : null;
  } catch {
    return null;
  }
}

/**
 * Finds what a pattern covers in a URL, the way exclude filters match:
 * the first match anywhere, ignoring case. Returns the match's start and
 * end, null when it does not match, or the browser's error for a pattern
 * that is not a valid regular expression.
 */
export function excludeMatch(pattern: string, url: string): { start: number; end: number } | null | { error: string } {
  let regex: RegExp;
  try {
    regex = new RegExp(pattern, "i");
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
  const m = regex.exec(url);
  return m ? { start: m.index, end: m.index + m[0].length } : null;
}

/**
 * Escapes the characters that mean something in a regular expression.
 */
function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Finds a host's domain without its subdomains, such as google.no for
 * accounts.google.no, keeping two-part endings such as bbc.co.uk whole.
 */
function siteDomain(host: string): string {
  const labels = host.split(".");
  const twoPartEnding = labels.length > 2 && /^[a-z]{2}$/.test(labels[labels.length - 1]) && /^(co|com|org|net|ac|gov|edu)$/.test(labels[labels.length - 2]);
  return labels.slice(twoPartEnding ? -3 : -2).join(".");
}

/**
 * Tells whether a match in a page's URL leaves out the page's domain, so
 * the pattern is not tied to that site and would hide matching pages on
 * any site. Returns the domain it reaches beyond, or null when the match
 * covers the domain (or the URL has no web address to compare with).
 */
export function reachesBeyondDomain(url: string, found: { start: number; end: number }): string | null {
  const u = webUrl(url);
  if (!u) return null;
  const hostStart = url.toLowerCase().indexOf(u.hostname, u.protocol.length);
  if (hostStart < 0) return null;
  const domain = siteDomain(u.hostname.replace(/^www\./, ""));
  const domainEnd = hostStart + u.hostname.length;
  const domainStart = domainEnd - domain.length;
  return found.start <= domainStart && found.end >= domainEnd ? null : domain;
}

/**
 * Lists what can be hidden for a page, narrowest first: the same page with
 * any query (when it has one, such as every Google search), everything
 * under its two closest folders, everything on its site, everything on its
 * domain and subdomains, and only this page (thisPage, the pattern made
 * from its whole address). An address that is not a web page gets only
 * "Only this page".
 */
export function hideChoices(url: string, thisPage: string): HideChoice[] {
  const out: HideChoice[] = [];
  const u = webUrl(url);
  if (u) {
    const host = u.hostname.replace(/^www\./, "");
    const parts = u.pathname.split("/").filter(Boolean);
    const folders = u.pathname.endsWith("/") ? parts.length : parts.length - 1;
    if ((u.search || u.hash) && !u.pathname.endsWith("/")) {
      out.push({ label: `Every ${host}${u.pathname} page, any query`, pattern: `${escapeRegex(`${host}${u.pathname}`)}(?:[?#]|$)` });
    }
    for (let n = Math.min(folders, 2); n >= 1; n--) {
      const prefix = `/${parts.slice(0, n).join("/")}/`;
      out.push({ label: `Everything under ${prefix}`, pattern: escapeRegex(`${host}${prefix}`) });
    }
    out.push({ label: `Everything on ${host}`, pattern: escapeRegex(`${host}/`) });
    const domain = siteDomain(host);
    if (domain !== host) out.push({ label: `Everything on ${domain} and its subdomains`, pattern: escapeRegex(`${domain}/`) });
  }
  out.push({ label: "Only this page", pattern: thisPage });
  return out;
}
