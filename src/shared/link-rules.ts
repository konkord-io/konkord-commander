import { SHORTCUTS_PAGE } from "./chrome-commands";

const NEVER_OPENED = new Set(["javascript:", "data:"]);
const WEB_SCHEMES = new Set(["http:", "https:"]);

export const OWN_CHROME_LINKS: readonly string[] = [SHORTCUTS_PAGE];

/**
 * Parses a URL the way Chrome would before opening it: surrounding spaces
 * are trimmed and the scheme is read in lower case, with tabs and line
 * breaks inside it ignored. Returns null for text that is not an absolute
 * URL.
 */
export function parseLink(url: unknown): URL | null {
  if (typeof url !== "string") return null;
  try {
    return new URL(url.trim());
  } catch {
    return null;
  }
}

/**
 * Tells whether a URL must never be opened from anywhere: a javascript: or
 * data: URL, in any letter case, or text that is no URL at all.
 */
export function isNeverOpened(url: unknown): boolean {
  const link = parseLink(url);
  return !link || NEVER_OPENED.has(link.protocol);
}

/**
 * Tells whether text parses as a javascript: or data: URL, in any letter
 * case or spacing. Unlike isNeverOpened, text that is no URL at all (such as
 * "acme.test" typed into the bookmark form) is not counted.
 */
export function hasNeverOpenedScheme(url: unknown): boolean {
  const link = parseLink(url);
  return !!link && NEVER_OPENED.has(link.protocol);
}

/**
 * Tells whether a URL is an ordinary web page, http or https.
 */
export function isWebUrl(url: unknown): boolean {
  const link = parseLink(url);
  return !!link && WEB_SCHEMES.has(link.protocol);
}

/**
 * Tells whether a URL is one of the chrome:// pages the extension itself
 * links to, such as Chrome's keyboard shortcuts page. Only these exact
 * addresses count, not other pages under chrome://.
 */
export function isOwnChromeLink(url: unknown): boolean {
  const link = parseLink(url);
  return !!link && OWN_CHROME_LINKS.includes(link.href);
}

/**
 * Gives the URL to open for a link from the web side of the extension
 * (GitHub, custom sources, favorites, recents, About): an http or https
 * page, or one of the extension's own chrome:// links. Returns null for
 * anything else, which must not be opened.
 */
export function webLink(url: unknown): string | null {
  if (isNeverOpened(url)) return null;
  if (!isWebUrl(url) && !isOwnChromeLink(url)) return null;
  return parseLink(url)?.href ?? null;
}

/**
 * Gives the URL to open for a page whose address came from the user's own
 * bookmarks or history: any scheme the page has, except javascript: and
 * data:. Returns null when it must not be opened. The caller still has to
 * look the URL up in bookmarks or history instead of trusting a message.
 */
export function storedLink(url: unknown): string | null {
  if (isNeverOpened(url)) return null;
  return parseLink(url)?.href ?? null;
}
