import css from "../ui/palette.css?inline";
import { createPalette } from "../ui/palette";
import { loadSettings, watchSettings } from "../shared/settings";
import type { RequestMessage, SearchResponse } from "../shared/types";

/**
 * Sends a typed request to the background service worker.
 */
function send<T>(msg: RequestMessage): Promise<T> {
  return chrome.runtime.sendMessage(msg);
}

/**
 * Starts the fallback popup-window palette: reads which tab it acts on from
 * the URL, loads the settings, mounts the shared UI, and closes the window
 * after opening a result or the settings, on Escape, or when it loses focus
 * (like Spotlight).
 */
async function main(): Promise<void> {
  const style = document.createElement("style");
  style.textContent = `${css}\nhtml, body { margin: 0; height: 100%; overflow: hidden; }`;
  document.head.append(style);

  const tabParam = new URLSearchParams(location.search).get("tabId");
  const tabId = tabParam ? Number(tabParam) : undefined;
  const app = document.getElementById("app");
  if (!app) return;

  const palette = createPalette(app, {
    variant: "window",
    settings: await loadSettings(),
    search: (query, seq) => send<SearchResponse>({ type: "search", query, seq }),
    open: async (item, mode) => {
      await send({ type: "open", item, mode, ctx: { tabId } });
      window.close();
    },
    onClose: () => {
      setTimeout(() => window.close(), 0);
    },
    openSettings: () => void send({ type: "openOptions" }),
  });
  watchSettings((next) => palette.applySettings(next));

  window.addEventListener("blur", () => window.close());
}

void main();
