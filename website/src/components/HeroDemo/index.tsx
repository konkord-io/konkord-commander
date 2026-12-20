import { useEffect, useRef, useState, type ReactNode } from "react";
import { DemoPlayer, initialView } from "./demo-script";
import "./demo.css";

const SMALL = "(max-width: 900px)";
const REDUCED = "(prefers-reduced-motion: reduce)";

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
 * A mock-up of the palette that plays a scripted loop: bookmarks, smart
 * search, ⌘K actions, /tabs, stacked /history and a GitHub command. On wide
 * screens it sits in the hero; on small screens it is hidden until open is
 * set, and then fills the screen as an overlay that onClose closes (✕, esc
 * or a click outside). The loop runs only while the demo is on screen and
 * the tab is visible; with reduced motion it shows the first scene still.
 */
export default function HeroDemo({ open, onClose }: { open: boolean; onClose: () => void }): ReactNode {
  const small = useMedia(SMALL);
  const reduced = useMedia(REDUCED);
  const stage = useRef<HTMLDivElement>(null);
  const query = useRef<HTMLSpanElement>(null);
  const chip = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const footer = useRef<HTMLDivElement>(null);
  const caption = useRef<HTMLDivElement>(null);
  const progress = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [onScreen, setOnScreen] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const first = initialView();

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
  const playing = shown && tabVisible && !reduced;

  useEffect(() => {
    if (!playing) return;
    const [q, c, l, f, cap, prog] = [query.current, chip.current, list.current, footer.current, caption.current, progress.current];
    if (!q || !c || !l || !f || !cap || !prog) return;
    const player = new DemoPlayer({ query: q, chip: c, list: l, footer: f, caption: cap, progress: prog });
    player.play();
    return () => player.stop();
  }, [playing]);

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
        <div className="kd-palette" aria-hidden>
          <div className="kd-input">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <span className="kd-field">
              <span ref={query} />
              <span className="kd-caret" />
            </span>
            <span ref={chip} className="kd-chip">
              {first.chip}
            </span>
          </div>
          <div ref={list} className="kd-list" dangerouslySetInnerHTML={{ __html: first.list }} />
          <div ref={footer} className="kd-footer" dangerouslySetInnerHTML={{ __html: first.footer }} />
        </div>
        <div className="kd-captionRow">
          <div ref={caption} className="kd-caption" dangerouslySetInnerHTML={{ __html: first.caption }} />
          <div ref={progress} className="kd-progress" />
        </div>
      </div>
    </div>
  );
}
