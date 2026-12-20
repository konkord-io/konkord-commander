import { backgroundHost, mountPaletteStyles } from "../ui/background-host";
import { createPalette } from "../ui/palette";
import { CLOSE_KEY, CLOSE_OVERLAY, QUERY_KEY, request, SET_QUERY_KEY } from "../shared/messaging";
import type { FaviconResponse } from "../shared/types";
import { loadSettings, watchSettings, type Settings } from "../shared/settings";

const ISOLATED_EVENTS = ["keydown", "keyup", "keypress", "input", "beforeinput", "paste", "copy", "cut"];

/**
 * Builds the overlay's favicon lookup: asks the background to turn an
 * extension _favicon URL into a data: URL, since the page cannot load
 * _favicon itself, and remembers each answer while the overlay is open so
 * re-rendered rows do not ask again.
 */
function faviconLookup(): (iconUrl: string) => Promise<string | null> {
  const seen = new Map<string, Promise<string | null>>();
  return (iconUrl) => {
    let hit = seen.get(iconUrl);
    if (!hit) {
      hit = request<FaviconResponse>({ type: "favicon", url: iconUrl }).then((r) => r.dataUrl);
      seen.set(iconUrl, hit);
    }
    return hit;
  };
}

type PaletteGlobal = typeof globalThis & {
  [CLOSE_KEY]?: () => void;
  [SET_QUERY_KEY]?: (query: string) => boolean;
  [QUERY_KEY]?: string | null;
};

/**
 * Mounts the overlay palette inside a closed shadow root at the top of the
 * page so page CSS cannot reach it, stops key events from leaking to the
 * page's own shortcuts, follows settings changes while open, starts with
 * the given query when a shortcut handed one over, and returns a function
 * that removes it again and restores focus.
 */
function openOverlay(settings: Settings, initialQuery: string | undefined): () => void {
  const hostEl = document.createElement("div");
  hostEl.style.cssText = "all: initial; position: fixed; inset: 0; z-index: 2147483647;";
  const shadow = hostEl.attachShadow({ mode: "closed" });
  mountPaletteStyles(shadow);
  for (const type of ISOLATED_EVENTS) {
    hostEl.addEventListener(type, (e) => e.stopPropagation());
  }
  const previouslyFocused = document.activeElement as HTMLElement | null;
  document.documentElement.append(hostEl);

  let removed = false;
  let unwatch = (): void => {};

  /**
   * Removes the overlay host, stops following settings and tab visibility,
   * and clears the toggle hook; safe to call twice. The overlay closes by
   * itself when its tab is hidden, like Spotlight when you switch away.
   */
  const teardown = (): void => {
    if (removed) return;
    removed = true;
    unwatch();
    hostEl.remove();
    delete (globalThis as PaletteGlobal)[CLOSE_KEY];
    delete (globalThis as PaletteGlobal)[SET_QUERY_KEY];
    previouslyFocused?.focus?.({ preventScroll: true });
  };

  const palette = createPalette(shadow, {
    variant: "overlay",
    settings,
    initialQuery,
    ...backgroundHost(),
    favicon: faviconLookup(),
    onClose: teardown,
  });
  (globalThis as PaletteGlobal)[SET_QUERY_KEY] = (query) => palette.setQuery(query);
  const unwatchSettings = watchSettings((next) => palette.applySettings(next));
  /**
   * Closes the palette when its tab becomes hidden, so it never waits in a
   * background tab.
   */
  const onVisibility = (): void => {
    if (document.visibilityState === "hidden") palette.destroy();
  };
  /**
   * Closes the palette when the background asks every other tab's overlay
   * to close, ignoring messages from anything but this extension.
   */
  const onMessage = (msg: unknown, sender: chrome.runtime.MessageSender): void => {
    if (sender.id === chrome.runtime.id && (msg as { type?: string })?.type === CLOSE_OVERLAY) palette.destroy();
  };
  document.addEventListener("visibilitychange", onVisibility);
  chrome.runtime.onMessage.addListener(onMessage);
  unwatch = () => {
    unwatchSettings();
    document.removeEventListener("visibilitychange", onVisibility);
    chrome.runtime.onMessage.removeListener(onMessage);
  };

  return () => {
    palette.destroy();
    teardown();
  };
}

/**
 * Entry point run on every injection: closes the overlay if it is open in
 * this page, otherwise loads the settings and opens it, so the shortcut
 * toggles. When a shortcut handed over a query (such as "/tabs ") and the
 * open overlay shows something else, it switches to that query instead of
 * closing. A placeholder hook covers the short settings load, so a second
 * press in that moment cancels instead of opening a second overlay.
 */
function toggle(): void {
  const g = globalThis as PaletteGlobal;
  const query = g[QUERY_KEY] ?? undefined;
  delete g[QUERY_KEY];
  const close = g[CLOSE_KEY];
  if (close) {
    if (query && g[SET_QUERY_KEY]?.(query)) return;
    close();
    return;
  }
  let cancelled = false;
  /**
   * Stands in as the close hook while settings load, so a second press in
   * that moment cancels the pending open instead of opening twice.
   */
  const pending = (): void => {
    cancelled = true;
    delete g[CLOSE_KEY];
  };
  g[CLOSE_KEY] = pending;
  void loadSettings().then((settings) => {
    if (cancelled || g[CLOSE_KEY] !== pending) return;
    g[CLOSE_KEY] = openOverlay(settings, query);
  });
}

toggle();
