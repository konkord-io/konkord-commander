const CACHE_LIMIT = 500;
const FAVICON_PATH = "/_favicon/";

const cache = new Map<string, Promise<string | null>>();

/**
 * Tells whether a URL is this extension's own favicon endpoint, so the
 * background only ever fetches site icons for the overlay and never an
 * arbitrary URL a message names. extensionOrigin is the extension's own
 * origin, such as chrome-extension://<id>; protocol and host are compared
 * because some URL parsers report "null" as the origin of that scheme.
 */
export function isOwnFaviconUrl(url: string, extensionOrigin: string): boolean {
  try {
    const u = new URL(url);
    const own = new URL(extensionOrigin);
    return u.protocol === own.protocol && u.host === own.host && u.pathname === FAVICON_PATH && u.username === "" && u.password === "";
  } catch {
    return false;
  }
}

/**
 * Encodes image bytes as a data: URL with the given content type, in chunks
 * so large icons do not overflow the argument limit of String.fromCharCode.
 */
export function bytesToDataUrl(bytes: Uint8Array, type: string): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${type || "image/png"};base64,${btoa(binary)}`;
}

/**
 * Fetches one favicon from the extension's own _favicon endpoint and returns
 * it as a data: URL, or null when the fetch fails or returns no image. The
 * endpoint answers a service worker without a content type, so a missing one
 * is taken as PNG, which is what it serves.
 */
async function fetchAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const type = res.headers.get("content-type") || "image/png";
    if (!type.startsWith("image/")) return null;
    return bytesToDataUrl(new Uint8Array(await res.arrayBuffer()), type);
  } catch {
    return null;
  }
}

/**
 * Resolves an extension _favicon URL to a data: URL for the in-page overlay,
 * so _favicon does not have to be web-accessible (which would let any site
 * probe the user's history through it). Refuses any other URL, and keeps the
 * most recent results in memory so repeated searches do not fetch again.
 */
export function faviconDataUrl(url: string): Promise<string | null> {
  if (!isOwnFaviconUrl(url, chrome.runtime.getURL("/"))) return Promise.resolve(null);
  const hit = cache.get(url);
  if (hit) {
    cache.delete(url);
    cache.set(url, hit);
    return hit;
  }
  const pending = fetchAsDataUrl(url);
  cache.set(url, pending);
  void pending.then((value) => {
    if (value === null) cache.delete(url);
  });
  while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
  return pending;
}
