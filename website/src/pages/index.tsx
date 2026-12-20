import Link from "@docusaurus/Link";
import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import Layout from "@theme/Layout";
import { useCallback, useState, type ReactNode } from "react";
import HeroDemo from "../components/HeroDemo";
import styles from "./index.module.css";
import { useInstallLabel } from "../lib/install-label";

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
 * to its section in the changelog. The version is the one the Chrome Web
 * Store serves (see scripts/live-version.mjs), so a release still in
 * Google's review does not show yet.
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
 * to action and a link to the privacy page on the left, and the playing
 * demo on the right. On small screens the demo opens in an overlay from Show demo.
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
        <Link className={styles.privacyLink} to="/docs/privacy">
          Private by design →
        </Link>
      </div>
      <HeroDemo open={demoOpen} onClose={closeDemo} />
    </header>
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
      </main>
    </Layout>
  );
}
