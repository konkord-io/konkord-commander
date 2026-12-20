import { SITE_COLOURS } from "./sample-data";

/**
 * Stands in for the extension's faviconUrl on the website, where there is no
 * extension favicon service: a rounded square in the site's colour with a
 * white dot, like the icons in the screenshots.
 */
export function faviconUrl(pageUrl: string): string {
  let host = "";
  try {
    host = new URL(pageUrl).hostname;
  } catch {
    host = "";
  }
  const colour = SITE_COLOURS[host] ?? (host === "github.com" || host.endsWith(".github.com") ? "#24292f" : "#71717a");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="${colour}"/><circle cx="16" cy="16" r="7" fill="#fff" opacity=".9"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
