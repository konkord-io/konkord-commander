import Link from "@docusaurus/Link";
import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import Layout from "@theme/Layout";
import { useCallback, useState, type ReactNode } from "react";
import HeroDemo from "../components/HeroDemo";
import styles from "./index.module.css";
import { useInstallLabel } from "../lib/install-label";

/**
 * Renders a shortcut such as "⌘⇧K" as one key cap per symbol, or a "/command"
 * as a single cap.
 */
function Keys({ value, large = false }: { value: string; large?: boolean }): ReactNode {
  const caps = value.startsWith("/") ? [value] : Array.from(value);
  return (
    <span className={styles.keys}>
      {caps.map((cap, i) => (
        <kbd key={i} className={large ? styles.capLarge : styles.cap}>
          {cap}
        </kbd>
      ))}
    </span>
  );
}

/**
 * Reads the Chrome Web Store listing address from the site config, so it is
 * set in one place.
 */
function useStoreUrl(): string {
  return String(useDocusaurusContext().siteConfig.customFields?.storeUrl ?? "");
}

/**
 * The calls to action: install from the Chrome Web Store, with the button
 * naming the visitor's browser, and read the docs. With onDemo, a third
 * button opens the demo; it only shows on small screens, where the demo is
 * not in the hero.
 */
function Ctas({ onDemo, className }: { onDemo?: () => void; className?: string }): ReactNode {
  const label = useInstallLabel();
  return (
    <div className={className ?? styles.ctas}>
      <Link className={styles.ctaPrimary} href={useStoreUrl()}>
        {label}
      </Link>
      <Link className={styles.ctaSecondary} to="/docs/">
        Read the docs
      </Link>
      {onDemo && (
        <button type="button" className={`${styles.ctaSecondary} ${styles.demoButton}`} onClick={onDemo}>
          ▶ Show demo
        </button>
      )}
    </div>
  );
}

/**
 * The small pill above the headline that names the latest release and links
 * to its section in the changelog. The version comes from the website's
 * package.json, which every release raises.
 */
function ReleasePill(): ReactNode {
  const version = String(useDocusaurusContext().siteConfig.customFields?.version ?? "");
  if (!version) return null;
  return (
    <Link className={styles.releasePill} to={`/changelog#v${version}`}>
      <span className={styles.releaseTag}>New</span>
      What's new in {version}
      <span aria-hidden> →</span>
    </Link>
  );
}

/**
 * The opening section: the release pill, headline, a short pitch, the calls
 * to action and the shortcut on the left, and the playing demo on the
 * right. On small screens the demo opens in an overlay from Show demo.
 */
function Hero(): ReactNode {
  const [demoOpen, setDemoOpen] = useState(false);
  const closeDemo = useCallback(() => setDemoOpen(false), []);
  return (
    <header className={styles.hero}>
      <div className={styles.heroCopy}>
        <ReleasePill />
        <h1 className={styles.heroTitle}>
          Efficiency tools
          <br />
          <span className={styles.heroAccent}>for your browser.</span>
        </h1>
        <p className={styles.heroText}>A command palette on top of any page. Find any bookmark, tab, page or repo in a few keystrokes, and act on it without the mouse. And that's just the start: stack your history, search your GitHub orgs, plug in your own services.</p>
        <Ctas onDemo={() => setDemoOpen(true)} className={styles.heroCtas} />
        <p className={styles.heroHint}>
          Then press <Keys value="⌘⇧K" /> on any page
        </p>
      </div>
      <HeroDemo open={demoOpen} onClose={closeDemo} />
    </header>
  );
}

/**
 * The privacy promise, short, with a link to the full Privacy page.
 */
function PrivacyBand(): ReactNode {
  return (
    <section className={styles.band}>
      <h2>Private by design</h2>
      <div className={styles.bandGrid}>
        <p>
          <strong>No account, no analytics.</strong> Nothing is sent to us or to third parties.
        </p>
        <p>
          <strong>Your data stays yours.</strong> Bookmarks, tabs and history are read only in your browser.
        </p>
        <p>
          <strong>Tokens stay local.</strong> They never sync and go only to GitHub or the source you set up.
        </p>
      </div>
      <Link to="/docs/privacy">Privacy, security and permissions →</Link>
    </section>
  );
}

/**
 * The product front page of the site.
 */
export default function Home(): ReactNode {
  return (
    <Layout title="Efficiency tools for your browser" description="A keyboard-first command palette for Chrome, Edge and other Chromium browsers: search bookmarks, tabs, history, GitHub repos and your own services.">
      <div className={styles.pageGlow} aria-hidden />
      <main className={styles.page}>
        <Hero />
        <PrivacyBand />
      </main>
    </Layout>
  );
}
