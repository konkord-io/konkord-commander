import { CLOSE_KEY, CLOSE_OVERLAY, FRAME_READY, frameUrl, QUERY_KEY, request, SET_QUERY_KEY } from "../shared/messaging";

const READY_TIMEOUT_MS = 2500;
const FRAME_CSS = "display: block; width: 100%; height: 100%; margin: 0; padding: 0; border: 0; background: transparent; color-scheme: light dark; opacity: 0;";

type PaletteGlobal = typeof globalThis & {
  [CLOSE_KEY]?: () => void;
  [SET_QUERY_KEY]?: (query: string) => void;
  [QUERY_KEY]?: string | null;
};

/**
 * Covers the page with a transparent iframe of the extension's own palette
 * page, inside a closed shadow root so page scripts and CSS cannot reach
 * the frame element. The whole palette, and everything typed into it, lives
 * in that extension-origin frame, so the page never sees its keystrokes.
 * Moves focus into the frame, shows it once the frame reports it started,
 * and opens the popup window instead when the frame never starts (a page
 * that blocks it). Closes when the background or the frame asks, or when
 * the tab is hidden. Returns a function that removes it again and restores
 * focus to what had it before.
 */
function openOverlay(initialQuery: string | undefined): () => void {
  const g = globalThis as PaletteGlobal;
  const hostEl = document.createElement("div");
  hostEl.style.cssText = "all: initial; position: fixed; inset: 0; z-index: 2147483647;";
  const shadow = hostEl.attachShadow({ mode: "closed" });
  const frame = document.createElement("iframe");
  frame.style.cssText = FRAME_CSS;
  frame.setAttribute("allow", "clipboard-write");
  frame.src = frameUrl(chrome.runtime.getURL("palette.html"), initialQuery);
  shadow.append(frame);

  const previouslyFocused = document.activeElement as HTMLElement | null;
  document.documentElement.append(hostEl);
  frame.focus();

  let removed = false;
  let ready = false;

  /**
   * Removes the frame, stops listening, clears the toggle hooks and gives
   * focus back to the page element that had it; safe to call twice.
   */
  const teardown = (): void => {
    if (removed) return;
    removed = true;
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisibility);
    chrome.runtime.onMessage.removeListener(onMessage);
    hostEl.remove();
    delete g[CLOSE_KEY];
    delete g[SET_QUERY_KEY];
    previouslyFocused?.focus?.({ preventScroll: true });
  };

  /**
   * Gives up on a frame that never started, which happens when the page
   * forbids it, and asks the background for the popup window instead.
   */
  const fallBack = (): void => {
    if (ready || removed) return;
    teardown();
    void request({ type: "openFallback", query: initialQuery }).catch(() => {});
  };
  const timer = window.setTimeout(fallBack, READY_TIMEOUT_MS);

  /**
   * Closes the overlay when its tab becomes hidden, so it never waits in a
   * background tab.
   */
  const onVisibility = (): void => {
    if (document.visibilityState === "hidden") teardown();
  };

  /**
   * Follows the background's messages, ignoring anything not from this
   * extension: shows and focuses the frame once it reports it started, and
   * removes it when the frame or the background asks it to close.
   */
  const onMessage = (msg: unknown, sender: chrome.runtime.MessageSender): void => {
    if (sender.id !== chrome.runtime.id) return;
    const type = (msg as { type?: string })?.type;
    if (type === CLOSE_OVERLAY) teardown();
    else if (type === FRAME_READY && !ready && !removed) {
      ready = true;
      window.clearTimeout(timer);
      frame.style.opacity = "1";
      frame.focus();
    }
  };
  document.addEventListener("visibilitychange", onVisibility);
  chrome.runtime.onMessage.addListener(onMessage);

  g[SET_QUERY_KEY] = (query) => {
    if (!ready) {
      teardown();
      return;
    }
    void request({ type: "frameQuery", query }).catch(() => {});
  };
  return teardown;
}

/**
 * Entry point run on every injection: closes the overlay if it is open in
 * this page, otherwise opens it, so the shortcut toggles. When a shortcut
 * handed over a query (such as "/tabs ") while the overlay is open, the
 * frame gets that query and either switches to it or, when it already
 * shows it, closes.
 */
function toggle(): void {
  const g = globalThis as PaletteGlobal;
  const query = g[QUERY_KEY] ?? undefined;
  delete g[QUERY_KEY];
  const close = g[CLOSE_KEY];
  if (close) {
    const setQuery = g[SET_QUERY_KEY];
    if (query && setQuery) setQuery(query);
    else close();
    return;
  }
  g[CLOSE_KEY] = openOverlay(query);
}

toggle();
