import css from "../ui/palette.css?inline";
import { createPalette } from "../ui/palette";
import { loadSettings, watchSettings, type Settings } from "../shared/settings";
import type { RequestMessage, SearchResponse } from "../shared/types";

const TOGGLE_KEY = "__konkordClose";
const ISOLATED_EVENTS = ["keydown", "keyup", "keypress", "input", "beforeinput", "paste", "copy", "cut"];

type PaletteGlobal = typeof globalThis & { [TOGGLE_KEY]?: () => void };

/**
 * Sends a typed request to the background service worker.
 */
function send<T>(msg: RequestMessage): Promise<T> {
  return chrome.runtime.sendMessage(msg);
}

/**
 * Mounts the overlay palette inside a closed shadow root at the top of the
 * page so page CSS cannot reach it, stops key events from leaking to the
 * page's own shortcuts, follows settings changes while open, and returns a
 * function that removes it again and restores focus.
 */
function openOverlay(settings: Settings): () => void {
  const hostEl = document.createElement("div");
  hostEl.style.cssText = "all: initial; position: fixed; inset: 0; z-index: 2147483647;";
  const shadow = hostEl.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = css;
  shadow.append(style);
  for (const type of ISOLATED_EVENTS) {
    hostEl.addEventListener(type, (e) => e.stopPropagation());
  }
  const previouslyFocused = document.activeElement as HTMLElement | null;
  document.documentElement.append(hostEl);

  let removed = false;
  let unwatch = (): void => {};

  /**
   * Removes the overlay host, stops following settings and clears the toggle
   * hook; safe to call twice.
   */
  const teardown = (): void => {
    if (removed) return;
    removed = true;
    unwatch();
    hostEl.remove();
    delete (globalThis as PaletteGlobal)[TOGGLE_KEY];
    previouslyFocused?.focus?.({ preventScroll: true });
  };

  const palette = createPalette(shadow, {
    variant: "overlay",
    settings,
    search: (query, seq) => send<SearchResponse>({ type: "search", query, seq }),
    open: async (item, mode) => {
      await send({ type: "open", item, mode });
    },
    onClose: teardown,
    openSettings: () => void send({ type: "openOptions" }),
  });
  unwatch = watchSettings((next) => palette.applySettings(next));

  return () => {
    palette.destroy();
    teardown();
  };
}

/**
 * Entry point run on every injection: closes the overlay if it is open in
 * this page, otherwise loads the settings and opens it, so the shortcut
 * toggles. A placeholder hook covers the short settings load, so a second
 * press in that moment cancels instead of opening a second overlay.
 */
function toggle(): void {
  const g = globalThis as PaletteGlobal;
  const close = g[TOGGLE_KEY];
  if (close) {
    close();
    return;
  }
  let cancelled = false;
  const pending = (): void => {
    cancelled = true;
    delete g[TOGGLE_KEY];
  };
  g[TOGGLE_KEY] = pending;
  void loadSettings().then((settings) => {
    if (cancelled || g[TOGGLE_KEY] !== pending) return;
    g[TOGGLE_KEY] = openOverlay(settings);
  });
}

toggle();
