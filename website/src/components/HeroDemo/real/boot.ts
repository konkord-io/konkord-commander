import { createFakeChrome } from "./fake-chrome";
import { DEMO_TAB_ID, installFetch, sampleData } from "./sample-data";

export interface DemoPalette {
  input: HTMLInputElement;
  root: ShadowRoot;
  setQuery(query: string): void;
  setTheme(accent: string, theme: "dark" | "light"): void;
  destroy(): void;
}

let booted: Promise<void> | null = null;

/**
 * Installs the fake chrome and fetch once and starts the extension's real
 * background code on this page, so the palette's requests are answered the
 * way the extension answers them.
 */
function bootBackground(version: string): Promise<void> {
  booted ??= (async () => {
    const g = globalThis as Record<string, unknown>;
    g.__KONKORD_RELOAD_PORT__ = null;
    g.chrome = createFakeChrome(sampleData(), DEMO_TAB_ID, version);
    installFetch();
    await import("../../../../../src/background/index");
  })();
  return booted;
}

/**
 * Starts the background if needed and mounts the extension's own palette, in
 * its demo variant, in a shadow root on the host element, styled by the
 * extension's own stylesheet plus a few lines that size it for the hero.
 */
export async function mountDemoPalette(host: HTMLElement, version: string, accent: string, theme: "dark" | "light"): Promise<DemoPalette> {
  await bootBackground(version);
  const [{ createPalette }, { backgroundHost, mountPaletteStyles }, { loadSettings }] = await Promise.all([
    import("../../../../../src/ui/palette"),
    import("../../../../../src/ui/background-host"),
    import("../../../../../src/shared/settings"),
  ]);
  const shadow = host.shadowRoot ?? host.attachShadow({ mode: "open" });
  shadow.replaceChildren();
  mountPaletteStyles(
    shadow,
    `.bp-demo { position: absolute; inset: 0; display: flex; }
     .bp-demo .bp-panel { flex: 1; min-height: 0; width: 100%; border-radius: 16px; background: var(--bp-bg); border: 1px solid var(--bp-border); box-shadow: var(--bp-shadow); }
     .bp-demo .bp-results { flex: 1; min-height: 0; overflow: hidden; }`,
  );
  let settings = { ...(await loadSettings()), accent, theme } as Awaited<ReturnType<typeof loadSettings>>;
  const palette = createPalette(shadow, {
    variant: "demo",
    settings,
    ...backgroundHost({ tabId: DEMO_TAB_ID }),
    whatsNew: async () => null,
    openSettings: () => {},
    onClose: () => {},
  });
  const input = shadow.querySelector<HTMLInputElement>(".bp-input");
  if (!input) throw new Error("The palette did not render");
  return {
    input,
    root: shadow,
    setQuery: (query) => void palette.setQuery(query),
    setTheme: (nextAccent, nextTheme) => {
      settings = { ...settings, accent: nextAccent, theme: nextTheme } as typeof settings;
      palette.applySettings(settings);
    },
    destroy: () => palette.destroy(),
  };
}
