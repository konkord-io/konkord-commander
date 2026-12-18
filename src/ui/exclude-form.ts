import { el } from "../shared/dom";
import { MOD_LABEL } from "../shared/platform";
import type { ExcludeFormSpec } from "../shared/types";

export interface ExcludeFormHandle {
  element: HTMLElement;
  focus(): void;
  value(): { pattern: string };
}

interface ExcludeFormCallbacks {
  onSubmit(): void;
  onBack(): void;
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

export interface ExcludeExample {
  label: string;
  pattern: string;
}

export const COMMON_EXCLUDES: ExcludeExample[] = [
  { label: "GitHub pull requests", pattern: "github\\.com/[^/]+/[^/]+/pull/" },
  { label: "Google searches", pattern: "google\\.[a-z.]+/search\\?" },
  { label: "Sign-in and sign-out pages", pattern: "/(login|logout|signin|sign-in|signout|oauth|sso)\\b" },
  { label: "Local development", pattern: "//(localhost|127\\.0\\.0\\.1)(:\\d+)?/" },
  { label: "Any address with a query string", pattern: "\\?." },
];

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
export function siteDomain(host: string): string {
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
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol)) return null;
  const hostStart = url.toLowerCase().indexOf(u.hostname, u.protocol.length);
  if (hostStart < 0) return null;
  const domain = siteDomain(u.hostname.replace(/^www\./, ""));
  const domainEnd = hostStart + u.hostname.length;
  const domainStart = domainEnd - domain.length;
  return found.start <= domainStart && found.end >= domainEnd ? null : domain;
}

/**
 * Suggests exclude patterns for a page, broadest last: the exact page,
 * the page with any query, everything under each of its parent paths (up
 * to three), everything on its site, and the site with all its
 * subdomains, followed by the common patterns that match this page (such
 * as GitHub pull requests on a pull request). Common patterns that do not
 * match the page are left out.
 */
export function excludeExamples(url: string): ExcludeExample[] {
  const out: ExcludeExample[] = [];
  let u: URL | null = null;
  try {
    u = new URL(url);
  } catch {
    u = null;
  }
  if (u && /^https?:$/.test(u.protocol)) {
    const host = u.hostname.replace(/^www\./, "");
    const path = u.pathname;
    out.push({ label: "This exact page", pattern: escapeRegex(`${host}${path}${u.search}`) });
    if (u.search || u.hash) out.push({ label: "This page with any query", pattern: escapeRegex(`${host}${path}`) });
    const parts = path.split("/").filter(Boolean);
    const lastIsFolder = path.endsWith("/");
    for (let n = parts.length - (lastIsFolder ? 0 : 1); n >= 1 && out.length < 5; n--) {
      const prefix = `/${parts.slice(0, n).join("/")}/`;
      if (prefix === path) continue;
      out.push({ label: `Everything under ${prefix}`, pattern: escapeRegex(`${host}${prefix}`) });
    }
    out.push({ label: `Everything on ${host}`, pattern: escapeRegex(`${host}/`) });
    const domain = siteDomain(host);
    if (domain !== host) out.push({ label: `All of ${domain} and its subdomains`, pattern: escapeRegex(`${domain}/`) });
  }
  const seen = new Set(out.map((e) => e.pattern));
  const fits = COMMON_EXCLUDES.filter((e) => {
    const found = excludeMatch(e.pattern, url);
    return !seen.has(e.pattern) && found !== null && "start" in found;
  });
  return [...out, ...fits];
}

/**
 * Builds the form for hiding pages like one from /history. At the top, set
 * off by a divider, a line saying what the pattern does, a line saying
 * where filters can later be changed, and the page's own URL with the part
 * the pattern covers in green, updated as you type. When the pattern does
 * not match the page, the URL turns orange with a warning under it; a
 * pattern that is not valid gets an error there. Below it the Pattern field, which starts
 * with the page's address as a regular expression, and right under that
 * examples for this page and common ones: ↑↓ or a click puts one in the
 * field. ↵ saves and esc goes back.
 */
export function createExcludeForm(spec: ExcludeFormSpec, callbacks: ExcludeFormCallbacks): ExcludeFormHandle {
  const form = el("div", "bp-form bp-exclude-form");
  const row = el("label", "bp-field bp-field-above");
  const input = el("input", "bp-field-input bp-field-mono");
  input.type = "text";
  input.spellcheck = false;
  input.autocomplete = "off";
  input.value = spec.pattern;
  input.placeholder = "Regular expression for the addresses to hide";
  row.append(el("span", "bp-field-label", "Pattern"), input);

  const head = el("div", "bp-exclude-head");
  const preview = el("div", "bp-url-preview");
  const about = el("div", "bp-field-note", "Hides every page whose address contains a match, like the green part below. Ignores case. Shorten it to hide more.");
  const status = el("div", "bp-field-note bp-url-status");
  const examples = excludeExamples(spec.url);
  const list = el("ul", "bp-examples");
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", "Examples");
  for (const [i, example] of examples.entries()) {
    const item = el("li", "bp-example");
    item.setAttribute("role", "option");
    item.dataset.index = String(i);
    item.append(el("span", "bp-example-label", example.label));
    item.title = example.pattern;
    list.append(item);
  }
  const examplesTitle = el("div", "bp-examples-title");
  examplesTitle.append(el("span", "", "Examples"), el("span", "bp-examples-help", "↑↓ or click to use one"));
  const manage = el("div", "bp-field-note", `Your filters can later be changed or removed on the History tab in settings (${MOD_LABEL};).`);
  head.append(about, manage, preview, status);
  form.append(head, row, examplesTitle, list);

  /**
   * Redraws the page's URL: the part the pattern covers in green, or the
   * whole URL in orange when the pattern does not match it, with a warning
   * (also given, with the match in orange, when the match leaves out the
   * page's domain, so it reaches other sites),
   * an error for a pattern that is not valid, or a hint for an empty one
   * under it.
   */
  const render = (): void => {
    const pattern = input.value.trim();
    for (const item of list.querySelectorAll<HTMLElement>(".bp-example")) {
      const on = examples[Number(item.dataset.index)]?.pattern === pattern;
      item.toggleAttribute("aria-selected", on);
      if (on) item.scrollIntoView({ block: "nearest" });
    }
    const found = pattern ? excludeMatch(pattern, spec.url) : null;
    preview.textContent = "";
    preview.classList.remove("bp-url-miss");
    status.classList.remove("bp-note-bad", "bp-note-warn");
    status.textContent = "";
    if (found && "start" in found && found.end > found.start) {
      const hit = el("mark", "bp-url-hit", spec.url.slice(found.start, found.end));
      preview.append(spec.url.slice(0, found.start), hit, spec.url.slice(found.end));
      const domain = reachesBeyondDomain(spec.url, found);
      if (domain) {
        hit.classList.add("bp-url-wide");
        status.textContent = `This goes far wider than ${domain}: it hides every matching page on any site.`;
        status.classList.add("bp-note-warn");
      }
      return;
    }
    preview.textContent = spec.url;
    if (!pattern) {
      status.textContent = "Write a regular expression for the addresses to hide.";
    } else if (found && "error" in found) {
      status.textContent = `Not a valid regular expression: ${found.error}`;
      status.classList.add("bp-note-bad");
    } else {
      preview.classList.add("bp-url-miss");
      status.textContent = "Does not match this page, so it would hide other pages but not this one.";
      status.classList.add("bp-note-warn");
    }
  };

  /**
   * Puts an example's pattern in the field and shows what it covers.
   */
  const useExample = (index: number): void => {
    const example = examples[(index + examples.length) % examples.length];
    if (!example) return;
    input.value = example.pattern;
    render();
  };

  input.addEventListener("input", render);
  list.addEventListener("mousedown", (e) => e.preventDefault());
  list.addEventListener("click", (e) => {
    const item = (e.target as HTMLElement).closest<HTMLElement>(".bp-example");
    if (item) useExample(Number(item.dataset.index));
  });
  form.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      callbacks.onSubmit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      callbacks.onBack();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const at = examples.findIndex((x) => x.pattern === input.value.trim());
      useExample(at < 0 ? (e.key === "ArrowDown" ? 0 : -1) : at + (e.key === "ArrowDown" ? 1 : -1));
    }
  });
  render();

  return {
    element: form,
    /**
     * Puts the caret at the end of the pattern, ready to shorten it.
     */
    focus() {
      input.focus({ preventScroll: true });
      input.setSelectionRange(input.value.length, input.value.length);
    },
    /**
     * Reads the pattern the form holds now.
     */
    value() {
      return { pattern: input.value };
    },
  };
}
