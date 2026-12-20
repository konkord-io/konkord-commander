import type { RequestMessage } from "./types";

/**
 * Message types sent to a tab by the background: CLOSE_OVERLAY tells the
 * content script to remove the palette frame, FRAME_READY tells it the
 * frame has started, and SET_FRAME_QUERY hands the frame a query from a
 * shortcut. They travel through chrome.runtime, never through the page.
 */
export const CLOSE_OVERLAY = "konkord:closeOverlay";
export const FRAME_READY = "konkord:frameReady";
export const SET_FRAME_QUERY = "konkord:setFrameQuery";

/**
 * Query parameter and value that make palette.html run as the overlay
 * frame inside a page rather than as the fallback popup window.
 */
export const FRAME_MODE_PARAM = "mode";
export const FRAME_MODE_OVERLAY = "overlay";

/**
 * Builds the address of the palette page in overlay mode from its base URL
 * (chrome.runtime.getURL("palette.html"), which content scripts get as the
 * session's dynamic URL), starting with the query a shortcut handed over,
 * if any.
 */
export function frameUrl(base: string, query: string | undefined): string {
  const url = new URL(base);
  url.searchParams.set(FRAME_MODE_PARAM, FRAME_MODE_OVERLAY);
  if (query) url.searchParams.set("q", query);
  return url.toString();
}

/**
 * Tells whether palette.html was opened as the overlay frame, from its
 * query string, rather than as the fallback popup window.
 */
export function isFrameMode(search: string): boolean {
  return new URLSearchParams(search).get(FRAME_MODE_PARAM) === FRAME_MODE_OVERLAY;
}

/**
 * Names of the globals an injected overlay leaves on the content script's
 * isolated world: the hook that closes it, the hook that switches its query, and the
 * query a shortcut hands over before the script runs. Shared so the content
 * script and the background spell them the same way.
 */
export const CLOSE_KEY = "__konkordClose";
export const SET_QUERY_KEY = "__konkordSetQuery";
export const QUERY_KEY = "__konkordQuery";

/**
 * Sends a request to the background service worker and resolves with its
 * reply, or rejects with the background's error message when the request
 * failed there. When the extension was reloaded or updated under an open
 * palette, it says so instead of Chrome's "Extension context invalidated".
 */
export async function request<T>(msg: RequestMessage): Promise<T> {
  let response: unknown;
  try {
    response = await chrome.runtime.sendMessage(msg);
  } catch (err) {
    if (!chrome.runtime?.id || /context invalidated/i.test(String(err))) {
      throw new Error("Konkord Commander was updated. Press esc and open it again.");
    }
    throw err;
  }
  if (response && typeof response === "object" && "error" in response) {
    throw new Error(String((response as { error: unknown }).error).replace(/^Error: /, ""));
  }
  return response as T;
}
