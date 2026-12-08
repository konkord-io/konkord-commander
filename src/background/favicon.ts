/**
 * Builds the extension-served favicon URL for a page, which works from both
 * the content-script overlay and the fallback window, even on pages whose
 * security policy blocks outside images.
 */
export function faviconUrl(pageUrl: string): string {
  const u = new URL(chrome.runtime.getURL("/_favicon/"));
  u.searchParams.set("pageUrl", pageUrl);
  u.searchParams.set("size", "32");
  return u.toString();
}
