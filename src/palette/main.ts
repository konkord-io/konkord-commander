import { backgroundHost, mountPaletteStyles } from "../ui/background-host";
import { createPalette } from "../ui/palette";
import { loadSettings, watchSettings } from "../shared/settings";

/**
 * Starts the fallback popup-window palette: reads which tab it acts on from
 * the URL, loads the settings, mounts the shared UI, and closes the window
 * after opening a result or the settings, on Escape, or when it loses focus
 * (like Spotlight).
 */
async function main(): Promise<void> {
  mountPaletteStyles(document.head, "html, body { margin: 0; height: 100%; overflow: hidden; }");

  const tabParam = new URLSearchParams(location.search).get("tabId");
  const tabId = tabParam ? Number(tabParam) : undefined;
  const app = document.getElementById("app");
  if (!app) return;

  const host = backgroundHost({ tabId });
  const palette = createPalette(app, {
    ...host,
    variant: "window",
    settings: await loadSettings(),
    initialQuery: new URLSearchParams(location.search).get("q") ?? undefined,
    open: async (item, mode) => {
      await host.open(item, mode);
      window.close();
    },
    onClose: () => {
      setTimeout(() => window.close(), 0);
    },
  });
  watchSettings((next) => palette.applySettings(next));

  window.addEventListener("blur", () => window.close());
}

void main();
