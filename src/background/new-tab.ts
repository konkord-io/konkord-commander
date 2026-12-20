const NEW_TAB_ADDRESSES = ["chrome://newtab/", "chrome://new-tab-page/", "chrome://new-tab-page-third-party/", "chrome-search://local-ntp/"];

/**
 * Tells whether a tab shows Chrome's own New Tab page, whatever search
 * engine draws it. Chrome forbids the overlay there, and the tab holds
 * nothing to lose, so Commander takes the tab over with its own page
 * instead of opening the fallback window.
 */
export function isNewTabPage(url: string | undefined): boolean {
  if (!url) return false;
  return NEW_TAB_ADDRESSES.some((address) => url === address.slice(0, -1) || url.startsWith(address));
}
