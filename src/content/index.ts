import css from "../ui/palette.css?inline";
import { createPalette } from "../ui/palette";
import { CLOSE_OVERLAY, request } from "../shared/messaging";
import { loadSettings, watchSettings, type Settings } from "../shared/settings";
import type { ActionsResponse, CommandsResponse, SearchResponse } from "../shared/types";

const TOGGLE_KEY = "__konkordClose";
const SET_QUERY_KEY = "__konkordSetQuery";
const QUERY_KEY = "__konkordQuery";
const ISOLATED_EVENTS = ["keydown", "keyup", "keypress", "input", "beforeinput", "paste", "copy", "cut"];

type PaletteGlobal = typeof globalThis & {
  [TOGGLE_KEY]?: () => void;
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
   * Removes the overlay host, stops following settings and tab visibility,
   * and clears the toggle hook; safe to call twice. The overlay closes by
   * itself when its tab is hidden, like Spotlight when you switch away.
   */
  const teardown = (): void => {
    if (removed) return;
    removed = true;
    unwatch();
    hostEl.remove();
    delete (globalThis as PaletteGlobal)[TOGGLE_KEY];
    delete (globalThis as PaletteGlobal)[SET_QUERY_KEY];
    previouslyFocused?.focus?.({ preventScroll: true });
  };

  const palette = createPalette(shadow, {
    variant: "overlay",
    settings,
    initialQuery,
    search: (query, seq) => request<SearchResponse>({ type: "search", query, seq }),
    open: async (item, mode) => {
      await request({ type: "open", item, mode });
    },
    onClose: teardown,
    openSettings: () => void request({ type: "openOptions" }),
    actions: async (item) => (await request<ActionsResponse>({ type: "actions", item })).actions,
    runAction: async (item, actionId, value) => {
      await request({ type: "runAction", item, actionId, value });
    },
    commands: async () => (await request<CommandsResponse>({ type: "commands" })).commands,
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
  const close = g[TOGGLE_KEY];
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
    delete g[TOGGLE_KEY];
  };
  g[TOGGLE_KEY] = pending;
  void loadSettings().then((settings) => {
    if (cancelled || g[TOGGLE_KEY] !== pending) return;
    g[TOGGLE_KEY] = openOverlay(settings, query);
  });
}

toggle();
