import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { DemoPalette } from "./real/boot";
import type { Driver } from "./real/script";
import "./demo.css";

const SMALL = "(max-width: 900px)";
const REDUCED = "(prefers-reduced-motion: reduce)";

const THEMES: { id: string; name: string; sh: number; sc: number; hh: number; hc: number }[] = [
  { id: "graphite", name: "Graphite", sh: 285, sc: 0.12, hh: 40, hc: 1 },
  { id: "konkord", name: "Konkord", sh: 45, sc: 1.3, hh: 55, hc: 1 },
  { id: "ocean", name: "Ocean", sh: 255, sc: 1.4, hh: 195, hc: 0.9 },
  { id: "forest", name: "Forest", sh: 160, sc: 1.3, hh: 75, hc: 1 },
  { id: "dusk", name: "Dusk", sh: 285, sc: 1.4, hh: 350, hc: 1 },
  { id: "wine", name: "Wine", sh: 10, sc: 1.3, hh: 85, hc: 0.9 },
  { id: "nordic", name: "Nordic", sh: 240, sc: 0.6, hh: 165, hc: 0.9 },
];

/**
 * Follows a media query, false during the server render.
 */
function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = (): void => setMatches(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);
  return matches;
}

/**
 * The extension's own palette, running on the page with sample bookmarks,
 * tabs, history, GitHub repos and an /ops service, played by a script that
 * types and presses keys: smart search, ⌘K actions, /tabs with several
 * picked, stacked /history, /gh and /ops. The palette code loads the first
 * time the demo comes on screen. On wide screens it sits in the hero; on
 * small screens it is hidden until open is set, and then fills the screen
 * as an overlay that onClose closes (✕, esc or a click outside). The loop
 * runs only while the demo is on screen and the tab is visible; with
 * reduced motion the palette shows its first view and stays still. Next to
 * it, a theme picker switches the palette between the extension's seven
 * accent pairs, in dark or light.
 */
export default function HeroDemo({ open, onClose }: { open: boolean; onClose: () => void }): ReactNode {
  const version = String(useDocusaurusContext().siteConfig.customFields?.version ?? "");
  const small = useMedia(SMALL);
  const reduced = useMedia(REDUCED);
  const stage = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const caption = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const palette = useRef<DemoPalette | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const [accent, setAccent] = useState("graphite");
  const [mode, setMode] = useState<"dark" | "light">("dark");
  const theme = useRef({ accent, mode });
  theme.current = { accent, mode };

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    const vis = (): void => setTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", vis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", vis);
    };
  }, []);

  const shown = small ? open : onScreen;

  useEffect(() => {
    const visible = window.matchMedia(SMALL).matches ? open : onScreen;
    if (!visible || palette.current || !host.current) return;
    let cancelled = false;
    void import("./real/boot")
      .then(({ mountDemoPalette }) => mountDemoPalette(host.current as HTMLDivElement, version, theme.current.accent, theme.current.mode))
      .then((p) => {
        if (cancelled) return p.destroy();
        palette.current = p;
        setReady(true);
      })
      .catch((err: unknown) => {
        console.error("Konkord demo failed to start", err);
        setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [open, onScreen, version]);

  useEffect(() => {
    palette.current?.setTheme(accent, mode);
  }, [accent, mode, ready]);

  const playing = ready && shown && tabVisible && !reduced;

  useEffect(() => {
    const visible = window.matchMedia(SMALL).matches ? open : onScreen;
    if (!playing || !visible || !palette.current) return;
    let driver: Driver | null = null;
    let stopped = false;
    void import("./real/script").then(({ Driver: D }) => {
      if (stopped || !palette.current) return;
      driver = new D(palette.current, caption.current);
      driver.play();
    });
    return () => {
      stopped = true;
      driver?.stop();
    };
  }, [playing, open, onScreen]);

  useEffect(() => {
    if (!(small && open)) return;
    closeButton.current?.focus();
    const key = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = "";
    };
  }, [small, open, onClose]);

  return (
    <div
      ref={stage}
      className={`kd-stage${small && open ? " kd-overlay" : ""}`}
      role={small ? "dialog" : undefined}
      aria-modal={small && open ? true : undefined}
      aria-label="Demo of Konkord Commander"
      onClick={(e) => {
        if (small && e.target === e.currentTarget) onClose();
      }}
    >
      {small && (
        <button ref={closeButton} type="button" className="kd-close" aria-label="Close demo" onClick={onClose}>
          ✕
        </button>
      )}
      <div className="kd-frame">
        <div ref={host} className={`kd-host${ready ? " kd-ready" : ""}`} aria-hidden>
          {failed && <p className="kd-failed">The demo could not start in this browser.</p>}
        </div>
        <div className="kd-captionRow">
          <div ref={caption} className="kd-caption" />
          <div className="kd-themes" role="group" aria-label="Theme">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                className="kd-swatch"
                title={t.name}
                aria-label={t.name}
                aria-pressed={accent === t.id}
                onClick={() => setAccent(t.id)}
                style={{ ["--sh" as string]: t.sh, ["--sc" as string]: t.sc, ["--hh" as string]: t.hh, ["--hc" as string]: t.hc }}
              >
                <span />
              </button>
            ))}
            <span className="kd-mode">
              <button type="button" aria-pressed={mode === "dark"} onClick={() => setMode("dark")}>
                Dark
              </button>
              <button type="button" aria-pressed={mode === "light"} onClick={() => setMode("light")}>
                Light
              </button>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
