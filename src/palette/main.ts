import { backgroundHost, mountPaletteStyles } from "../ui/background-host";
import { createPalette } from "../ui/palette";
import { isFrameMode, request, SET_FRAME_QUERY } from "../shared/messaging";
import { loadSettings, PALETTE_WIDTH_PX, watchSettings, type PaletteWidth } from "../shared/settings";
import { recentredLeft } from "../background/window-bounds";

const FRAME_CSS = "html, body { margin: 0; height: 100%; overflow: hidden; overscroll-behavior: none; background: transparent; }";
const WINDOW_CSS = "html, body { margin: 0; height: 100%; overflow: hidden; }";

/**
 * Starts the palette inside the transparent frame the content script lays
 * over a page: the overlay look, the tab taken from the frame's own tab by
 * the background, and closing through the background, which tells the
 * content script to remove the frame. Takes a query a shortcut hands over
 * while open, closing instead when that query already shows, and tells the
 * content script it has started so the frame becomes visible.
 */
async function startFrame(app: HTMLElement, params: URLSearchParams): Promise<void> {
  mountPaletteStyles(document.head, FRAME_CSS);
  const palette = createPalette(app, {
    ...backgroundHost(),
    variant: "overlay",
    settings: await loadSettings(),
    initialQuery: params.get("q") ?? undefined,
    onClose: () => {
      void request({ type: "closeFrame" }).catch(() => {});
    },
  });
  watchSettings((next) => palette.applySettings(next));
  chrome.runtime.onMessage.addListener((msg: unknown, sender) => {
    if (sender.id !== chrome.runtime.id) return;
    const m = msg as { type?: string; query?: unknown };
    if (m?.type === SET_FRAME_QUERY && typeof m.query === "string") {
      if (!palette.setQuery(m.query)) palette.destroy();
    }
  });
  await request({ type: "frameReady" }).catch(() => {});
}

/**
 * Resizes the fallback window to the given Width setting, keeping it centred
 * where it is, since the window's size is fixed when it opens and the
 * palette fills whatever width the window has.
 */
async function resizeWindow(width: PaletteWidth): Promise<void> {
  const current = await chrome.windows.getCurrent().catch(() => null);
  if (current?.id == null) return;
  const px = PALETTE_WIDTH_PX[width];
  await chrome.windows.update(current.id, { width: px, left: recentredLeft(current, px) }).catch(() => {});
}

/**
 * Starts the fallback popup-window palette: reads which tab it acts on from
 * the URL, mounts the shared UI, and closes the window after opening a
 * result or the settings, on Escape, or when it loses focus (like
 * Spotlight).
 */
async function startWindow(app: HTMLElement, params: URLSearchParams): Promise<void> {
  mountPaletteStyles(document.head, WINDOW_CSS);
  const tabParam = params.get("tabId");
  const tabId = tabParam ? Number(tabParam) : undefined;
  const host = backgroundHost({ tabId });
  const settings = await loadSettings();
  let width = settings.width;
  const palette = createPalette(app, {
    ...host,
    variant: "window",
    settings,
    initialQuery: params.get("q") ?? undefined,
    open: async (item, mode) => {
      await host.open(item, mode);
      window.close();
    },
    onClose: () => {
      setTimeout(() => window.close(), 0);
    },
  });
  watchSettings((next) => {
    palette.applySettings(next);
    if (next.width !== width) {
      width = next.width;
      void resizeWindow(width);
    }
  });

  window.addEventListener("blur", () => window.close());
}

/**
 * Entry point of palette.html, which serves two roles: the overlay frame a
 * content script puts over a page (marked in its query string), and the
 * fallback popup window for pages where Chrome forbids injection.
 */
async function main(): Promise<void> {
  const app = document.getElementById("app");
  if (!app) return;
  const params = new URLSearchParams(location.search);
  if (isFrameMode(location.search)) await startFrame(app, params);
  else await startWindow(app, params);
}

void main();
