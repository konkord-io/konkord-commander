import Link from "@docusaurus/Link";
import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import useBaseUrl from "@docusaurus/useBaseUrl";
import Layout from "@theme/Layout";
import type { ReactNode } from "react";
import styles from "./index.module.css";
import { useInstallLabel } from "../lib/install-label";

interface Feature {
  keys: string;
  title: string;
  text: string;
}

const FEATURES: Feature[] = [
  { keys: "⌘⇧K", title: "Bookmarks, instantly", text: "Fuzzy search across titles, URLs and folders. Recents and favorites are there before you type." },
  { keys: "/tabs", title: "Tabs and history", text: "Jump to any open tab in any window, or reopen a page from the last 30 days." },
  { keys: "/gh", title: "GitHub repos", text: "Search every repo in your orgs and open its issues, pull requests or Actions in one keystroke." },
  { keys: "/ops", title: "Your own services", text: "Point a command at any service that speaks a small JSON protocol: runbooks, dashboards, deploys." },
  { keys: "⌘K", title: "Actions on everything", text: "Edit, copy, move, close or call. Every result has its actions one shortcut away." },
  { keys: "⌘⇧S", title: "Favorites", text: "Star what you use most. Favorites rank first and sync with your Chrome profile." },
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
    image: "/img/screens/actions.png",
    alt: "The ⌘K actions menu for a bookmark",
    eyebrow: "Actions",
    title: "Find it, then do something with it",
    text: "Press ⌘K on any result for what you can do with it: edit or move a bookmark, copy a clone URL, close a tab, add a favorite. Folders, windows and tab groups have actions too. Type to filter the actions, esc to go back.",
    link: { to: "/docs/using-the-palette#actions-with-k", label: "Using the palette" },
  },
  {
    image: "/img/screens/favorites.png",
    alt: "Favorites and Recents before anything is typed",
    eyebrow: "Favorites · Recents",
    title: "What you use most, before you type",
    text: "Star a bookmark, tab, page, repo or result and it is there the moment the palette opens, in your own order. Recents show what you opened last. /tabs, /gha and your own services keep favorites and recents of their own.",
    link: { to: "/docs/favorites", label: "Favorites and recents" },
  },
  {
    image: "/img/screens/tabs.png",
    alt: "Open tabs grouped by window",
    eyebrow: "/tabs · /history",
    title: "Every tab, every window",
    text: "Open tabs grouped by window and tab group, with the tabs you just left on top. Switch, close, or pull a tab into this window. History is a keystroke away too, grouped by day.",
    link: { to: "/docs/commands", label: "Built-in commands" },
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
    image: "/img/screens/picks.png",
    alt: "Three tabs picked, with Actions for 3 tabs in the footer",
    eyebrow: "Pick several",
    title: "Pick a few, act on all",
    text: "Pick tabs, bookmarks or history pages with ⇧↑↓ or ⌘-click, then move, group, open, copy, favorite, close or delete them in one go. Anything that can't easily be undone asks first.",
    link: { to: "/docs/using-the-palette#pick-several", label: "Pick several" },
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
  {
    image: "/img/screens/accents.png",
    alt: "The palette in several accent colours",
    eyebrow: "Settings",
    title: "Make it yours",
    text: "Seven accent colour pairs, each a background and a highlight colour, light and dark, density, width, blur, dimming and transparency. Everything syncs and applies instantly, and /settings finds any setting by name.",
    link: { to: "/docs/settings", label: "All settings" },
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
 * The two calls to action used on the page: install from the Chrome Web
 * Store, with the button naming the visitor's browser, or read the docs.
 */
function Ctas(): ReactNode {
  const label = useInstallLabel();
  return (
    <div className={styles.ctas}>
      <Link className={styles.ctaPrimary} href={useStoreUrl()}>
        {label}
      </Link>
      <Link className={styles.ctaSecondary} to="/docs/">
        Read the docs
      </Link>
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
 * The opening section: headline, the palette shortcut, the two calls to
 * action and the main screenshot with its coral glow.
 */
function Hero(): ReactNode {
  return (
    <header className={styles.hero}>
      <div className={styles.heroGlow} aria-hidden />
      <div className={styles.heroInner}>
        <ReleasePill />
        <p className={styles.eyebrow}>Command palette for Chromium browsers</p>
        <h1 className={styles.heroTitle}>
          Efficiency tools
          <br />
          <span className={styles.heroAccent}>for your browser.</span>
        </h1>
        <p className={styles.heroText}>
          Konkord Commander puts a Spotlight-style palette on top of any page. Search bookmarks, tabs, history, GitHub repos and your own services, and act on them without touching the mouse.
        </p>
        <div className={styles.heroKeys}>
          <Keys value="⌘⇧K" large />
        </div>
        <Ctas />
      </div>
      <div className={styles.heroShot}>
        <img src={useBaseUrl("/img/screens/hero.png")} alt="Konkord Commander searching bookmarks over a web page" />
      </div>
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
      <main className={styles.page}>
        <Hero />
        <FeatureGrid />
        <section className={styles.section}>
          {SHOWCASES.map((item, i) => (
            <ShowcaseRow key={item.title} item={item} flip={i % 2 === 1} />
          ))}
        </section>
        <PrivacyBand />
        <section className={styles.finalCta}>
          <Ctas />
        </section>
      </main>
    </Layout>
  );
}
