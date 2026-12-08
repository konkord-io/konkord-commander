import css from "../ui/palette.css?inline";
import { createPalette } from "../ui/palette";
import type { RequestMessage, SearchResponse } from "../shared/types";

/**
 * Sends a typed request to the background service worker.
 */
function send<T>(msg: RequestMessage): Promise<T> {
  return chrome.runtime.sendMessage(msg);
}

/**
 * Starts the fallback popup-window palette: reads which tab it acts on from
 * the URL, mounts the shared UI, and closes the window after opening a
 * result, on Escape, or when it loses focus (like Spotlight).
 */
function main(): void {
  const style = document.createElement("style");
  style.textContent = `${css}\nhtml, body { margin: 0; height: 100%; overflow: hidden; }`;
  document.head.append(style);

  const tabParam = new URLSearchParams(location.search).get("tabId");
  const tabId = tabParam ? Number(tabParam) : undefined;
  const app = document.getElementById("app");
  if (!app) return;

  createPalette(app, {
    variant: "window",
    search: (query, seq) => send<SearchResponse>({ type: "search", query, seq, ctx: { tabId } }),
    open: async (item, mode) => {
      await send({ type: "open", item, mode, ctx: { tabId } });
      window.close();
    },
    onClose: () => {
      setTimeout(() => window.close(), 0);
    },
  });

  window.addEventListener("blur", () => window.close());
}

main();
