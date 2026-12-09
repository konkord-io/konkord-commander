import css from "../ui/palette.css?inline";
import { createPalette } from "../ui/palette";
import { request } from "../shared/messaging";
import { loadSettings, watchSettings } from "../shared/settings";
import type { ActionsResponse, CommandsResponse, SearchResponse } from "../shared/types";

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
    initialQuery: new URLSearchParams(location.search).get("q") ?? undefined,
    search: (query, seq) => request<SearchResponse>({ type: "search", query, seq, ctx: { tabId } }),
    open: async (item, mode) => {
      await request({ type: "open", item, mode, ctx: { tabId } });
      window.close();
    },
    onClose: () => {
      setTimeout(() => window.close(), 0);
    },
    openSettings: () => void request({ type: "openOptions" }),
    actions: async (item) => (await request<ActionsResponse>({ type: "actions", item, ctx: { tabId } })).actions,
    runAction: async (item, actionId, value) => {
      await request({ type: "runAction", item, actionId, value, ctx: { tabId } });
    },
    commands: async () => (await request<CommandsResponse>({ type: "commands" })).commands,
  });
  watchSettings((next) => palette.applySettings(next));

  window.addEventListener("blur", () => window.close());
}

void main();
