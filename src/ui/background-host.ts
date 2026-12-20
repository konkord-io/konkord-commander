import { request } from "../shared/messaging";
import type { ActionsResponse, CommandsResponse, NoticeResponse, OpenContext, RunActionResponse, SearchResponse } from "../shared/types";
import css from "./palette.css?inline";
import type { PaletteHost } from "./palette";

/**
 * Builds the palette host functions that talk to the background service
 * worker: search, open, the ⌘K actions, the "/" command list, opening
 * Settings, and the welcome or update notice and its dismissal. The overlay and the fallback window differ only in the context
 * they pass (the originating tab) and in what happens after a result opens,
 * so both build on this instead of repeating the request wiring.
 */
export function backgroundHost(
  ctx?: OpenContext,
): Required<Pick<PaletteHost, "search" | "open" | "actions" | "runAction" | "commands" | "openSettings" | "notice" | "dismissNotice">> {
  return {
    search: (query, seq, limit, folderId) => request<SearchResponse>({ type: "search", query, seq, limit, ctx, folderId }),
    open: async (item, mode) => {
      await request({ type: "open", item, mode, ctx });
    },
    actions: async (item) => (await request<ActionsResponse>({ type: "actions", item, ctx })).actions,
    runAction: async (item, actionId, value, mode) =>
      (await request<RunActionResponse>({ type: "runAction", item, actionId, value, mode, ctx })).message,
    commands: async () => (await request<CommandsResponse>({ type: "commands" })).commands,
    openSettings: (tab) => void request({ type: "openOptions", tab }),
    notice: async () => (await request<NoticeResponse>({ type: "notice" })).notice,
    dismissNotice: async (id) => {
      await request({ type: "dismissNotice", id });
    },
  };
}

/**
 * Adds the palette stylesheet to a shadow root or page element, followed by
 * any page-specific CSS, so the overlay, the fallback window and the
 * options-page preview all render the palette from the same styles.
 */
export function mountPaletteStyles(target: ParentNode, extraCss = ""): void {
  const style = document.createElement("style");
  style.textContent = extraCss ? `${css}\n${extraCss}` : css;
  target.append(style);
}
