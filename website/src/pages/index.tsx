import Link from "@docusaurus/Link";
import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import useBaseUrl from "@docusaurus/useBaseUrl";
import Layout from "@theme/Layout";
import { useCallback, useState, type ReactNode } from "react";
import HeroDemo from "../components/HeroDemo";
import styles from "./index.module.css";
import { useInstallLabel } from "../lib/install-label";

interface Feature {
  keys: string;
  title: string;
  text: string;
}

const FEATURES: Feature[] = [
  { keys: "⌘⇧K", title: "Bookmarks, instantly", text: "Smart search across titles, URLs and folders. Recents and favorites are there before you type." },
  { keys: "/tabs", title: "Tabs and history", text: "Jump to any open tab in any window, or reopen a page from the last 30 days." },
  { keys: "/gh", title: "GitHub repos", text: "Search every repo in your orgs and open its issues, pull requests or Actions in one keystroke." },
  { keys: "/ops", title: "Your own services", text: "Point a command at any service that speaks a small JSON protocol: runbooks, dashboards, deploys." },
  { keys: "⌘K", title: "Actions on everything", text: "Edit, copy, move, close or call. Every result has its actions one shortcut away." },
  { keys: "⌘⇧S", title: "Favorites", text: "Star what you use most. Favorites rank first and sync with your Chrome profile." },
];

interface ConfigTile {
  icon: string;
  title: string;
  items: ReactNode[];
}

const CONFIG_TILES: ConfigTile[] = [
  {
    icon: "/",
    title: "Your commands",
    items: [
      <><code>/w</code> for a bookmark folder</>,
      <><code>/gh</code> for your GitHub orgs</>,
      <><code>/ops</code> for your own services</>,
      <>Your own prefix: <span className={styles.nowrap}><code>/</code> <code>&gt;</code> <code>:</code> <code>;</code> <code>!</code></span></>,
    ],
  },
  {
    icon: "⌘",
    title: "Your keys",
    items: [
      <>A shortcut per command, such as <kbd>⌘1</kbd></>,
      <>Rebind every palette shortcut</>,
      <>Pick what <kbd>↵</kbd> does</>,
    ],
  },
  {
    icon: "◐",
    title: "Your look",
    items: [<>Seven accent colour pairs, light and dark</>, <>Width, density, blur, dim, glow</>],
  },
  {
    icon: "≡",
    title: "Your results",
    items: [
      <>How many favorites and recents</>,
      <>How <code>/history</code> sorts</>,
      <>Stacks and pages to hide</>,
    ],
  },
];

interface Showcase {
  image: string;
  alt: string;
  eyebrow: string;
  title: string;
  text: string;
  link: { to: string; label: string };
}

const SHOWCASES: Showcase[] = [
  {
    image: "/img/screens/picks.png",
    alt: "Three tabs picked, with Actions for 3 tabs in the footer",
    eyebrow: "Actions · Pick several",
    title: "Act on one, or on many",
    text: "Press ⌘K on any result for what you can do with it: edit or move a bookmark, copy a clone URL, close a tab, add a favorite. Pick several rows with ⇧↑↓ or ⌘-click and do it to all of them at once. Anything that can't easily be undone asks first.",
    link: { to: "/docs/using-the-palette#actions-with-k", label: "Using the palette" },
  },
  {
    image: "/img/screens/stacks.png",
    alt: "History with pages folded into stacks such as Pipelines · api and Acme Docs",
    eyebrow: "Stacks",
    title: "History, neatly stacked",
    text: "Say which addresses belong together and /history folds them into one stack: every run of a pipeline, every page of your docs, one stack per repo's pull requests. Open a stack in place, or open all its pages at once.",
    link: { to: "/docs/settings#history", label: "Set up stacks" },
  },
  {
    image: "/img/screens/folders.png",
    alt: "Inside a bookmark folder, searching only there",
    eyebrow: "Folders",
    title: "Step into folders and orgs",
    text: "Enter a bookmark folder, a favorites list or a GitHub org with → and search only inside it. ⌫ goes up a level, esc straight back out.",
    link: { to: "/docs/using-the-palette", label: "Using the palette" },
  },
  {
    image: "/img/screens/custom-source.png",
    alt: "A custom source with grouped results and status",
    eyebrow: "Custom sources",
    title: "Bring your own backend",
    text: "Give a command an address and a token. Your service returns results, groups and actions: open a dashboard, copy an ID, or restart a service after a confirmation.",
    link: { to: "/docs/custom-sources", label: "Read the protocol" },
  },
];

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
 * The grid of six short feature cards, each led by its shortcut or command.
 */
function FeatureGrid(): ReactNode {
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>Built for the keyboard</h2>
      <p className={styles.sectionText}>Everything you reach for in a day, behind a few keys.</p>
      <div className={styles.grid}>
        {FEATURES.map((f) => (
          <div key={f.title} className={styles.card}>
            <Keys value={f.keys} />
            <h3>{f.title}</h3>
            <p>{f.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/**
 * One wide row pairing a screenshot with its explanation; every other row
 * puts the image on the right.
 */
function ShowcaseRow({ item, flip }: { item: Showcase; flip: boolean }): ReactNode {
  return (
    <div className={flip ? `${styles.showcase} ${styles.showcaseFlip}` : styles.showcase}>
      <div className={styles.showcaseShot}>
        <img src={useBaseUrl(item.image)} alt={item.alt} loading="lazy" />
      </div>
      <div className={styles.showcaseText}>
        <p className={styles.eyebrow}>{item.eyebrow}</p>
        <h2>{item.title}</h2>
        <p>{item.text}</p>
        <Link to={item.link.to}>{item.link.label} →</Link>
      </div>
    </div>
  );
}

/**
 * The section that shows how much can be set up: four tiles for commands,
 * keys, look and results next to the palette in several accent colours,
 * with a link to all settings.
 */
function Configure(): ReactNode {
  return (
    <section className={styles.section}>
      <p className={`${styles.eyebrow} ${styles.center}`}>Configurable</p>
      <h2 className={styles.sectionTitle}>Set it up your way</h2>
      <p className={styles.sectionText}>Your commands, your keys, your look. Almost everything in the palette is a setting, and they all sync with your Chrome profile.</p>
      <div className={styles.configLayout}>
        <div className={styles.configGrid}>
          {CONFIG_TILES.map((tile) => (
            <div key={tile.title} className={styles.card}>
              <h3>{tile.title}</h3>
              <ul className={styles.configList}>
                {tile.items.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <figure className={styles.configShot}>
          <img src={useBaseUrl("/img/screens/accents.png")} alt="The palette in several accent colours" loading="lazy" />
          <figcaption>Seven accent colour pairs, in light and dark</figcaption>
        </figure>
      </div>
      <p className={styles.sectionLink}>
        Settle in once, take it anywhere: export and import everything. <Link to="/docs/settings">All settings →</Link>
      </p>
    </section>
  );
}

/**
 * The privacy promise, short, with a link to the full Privacy page, and the
 * calls to action once more at the end of the page.
 */
function PrivacyBand(): ReactNode {
  return (
    <section className={styles.band}>
      <div>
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
      </div>
      <Ctas className={styles.bandCtas} />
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
        <FeatureGrid />
        <section className={styles.section}>
          {SHOWCASES.map((item, i) => (
            <ShowcaseRow key={item.title} item={item} flip={i % 2 === 1} />
          ))}
        </section>
        <Configure />
        <PrivacyBand />
      </main>
    </Layout>
  );
}
