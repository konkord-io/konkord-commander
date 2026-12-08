import css from "../ui/palette.css?inline";
import { createPalette } from "../ui/palette";
import type { RequestMessage, SearchResponse } from "../shared/types";

const TOGGLE_KEY = "__bookmarkPaletteClose";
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
 * page's own shortcuts, and returns a function that removes it again and
 * restores focus.
 */
function openOverlay(): () => void {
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

  /**
   * Removes the overlay host and clears the toggle hook; safe to call twice.
   */
  const teardown = (): void => {
    if (removed) return;
    removed = true;
    hostEl.remove();
    delete (globalThis as PaletteGlobal)[TOGGLE_KEY];
    previouslyFocused?.focus?.({ preventScroll: true });
  };

  const palette = createPalette(shadow, {
    variant: "overlay",
    search: (query, seq) => send<SearchResponse>({ type: "search", query, seq }),
    open: async (item, mode) => {
      await send({ type: "open", item, mode });
    },
    onClose: teardown,
  });

  return () => {
    palette.destroy();
    teardown();
  };
}

/**
 * Entry point run on every injection: closes the overlay if it is open in
 * this page, otherwise opens it, so the shortcut toggles.
 */
function toggle(): void {
  const g = globalThis as PaletteGlobal;
  const close = g[TOGGLE_KEY];
  if (close) {
    close();
    return;
  }
  g[TOGGLE_KEY] = openOverlay();
}

toggle();
