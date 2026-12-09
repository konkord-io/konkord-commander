import type { RequestMessage } from "./types";

export const CLOSE_OVERLAY = "konkord:closeOverlay";

/**
 * Names of the globals an injected overlay leaves on the page's isolated
 * world: the hook that closes it, the hook that switches its query, and the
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
