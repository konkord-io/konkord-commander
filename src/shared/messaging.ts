import type { RequestMessage } from "./types";

export const CLOSE_OVERLAY = "konkord:closeOverlay";

/**
 * Sends a request to the background service worker and resolves with its
 * reply, or rejects with the background's error message when the request
 * failed there.
 */
export async function request<T>(msg: RequestMessage): Promise<T> {
  const response = await chrome.runtime.sendMessage(msg);
  if (response && typeof response === "object" && "error" in response) {
    throw new Error(String((response as { error: unknown }).error).replace(/^Error: /, ""));
  }
  return response as T;
}
