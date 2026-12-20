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
  { keys: "⌘⇧K", title: "Bookmarks, instantly", text: "Smart search across titles, URLs and folders. Recents and favorites are there before you type." },
  { keys: "/tabs", title: "Tabs and history", text: "Jump to any open tab in any window, or reopen a page from the last 30 days." },
  { keys: "/gh", title: "GitHub repos", text: "Search every repo in your orgs and open its issues, pull requests or Actions in one keystroke." },
  { keys: "/ops", title: "Your own services", text: "Point a command at any service that speaks a small JSON protocol: runbooks, dashboards, deploys." },
  { keys: "⌘K", title: "Actions on everything", text: "Edit, copy, move, close or call. Every result has its actions one shortcut away." },
  { keys: "⌘⇧S", title: "Favorites", text: "Star what you use most. Favorites rank first and sync with your Chrome profile." },
];

interface SearchExample {
  query: string;
  icon: string;
  iconColor: string;
  title: string;
  url: string;
  folder: string;
  other: string;
  heading: string;
  text: string;
}

const SEARCH_EXAMPLES: SearchExample[] = [
  {
    query: "pasta recipes",
    icon: "🍝",
    iconColor: "#3f2a1d",
    title: "Weeknight [pasta]",
    url: "cooking.example.com/weeknight-pasta",
    folder: "[Recipes]",
    other: "~Bread recipes~ · no “pasta”",
    heading: "Every word counts",
    text: "Type a few words in any order. Each must be in the title, address or folder, so the list shrinks with every word.",
  },
  {
    query: "BFE",
    icon: "🛒",
    iconColor: "#1f3340",
    title: "[B]lender [F]usion [E]lite",
    url: "shop.example.com/blender-fusion-elite",
    folder: "Kitchen",
    other: "~Buffet ideas~ · b, f, e only inside a word",
    heading: "Capitals are word starts",
    text: "Type the initials in capitals. Letters are never picked from the middle of words, so every hit makes sense.",
  },
  {
    query: "wikipedia",
    icon: "W",
    iconColor: "#3a3a3a",
    title: "[Wikipedia]",
    url: "www.[wikipedia].org",
    folder: "Bookmarks bar",
    other: "2nd: [Wikipedia]: Featured articles",
    heading: "The best match wins",
    text: "The site before its subpages, titles before addresses, whole words before fragments, and your favorites first.",
  },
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
      <>Pick what <kbd>↵</kbd> does: same tab, new tab, window</>,
    ],
  },
  {
    icon: "◐",
    title: "Your look",
    items: [<>Seven accent colour pairs, light and dark</>, <>Width, density, blur, dim, glow</>, <>How much of the page shows through</>],
  },
  {
    icon: "≡",
    title: "Your results",
    items: [
      <>How many favorites and recents</>,
      <>How <code>/history</code> sorts: habit, match, address, newest</>,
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
  whole?: boolean;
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
    whole: true,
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
          Konkord Commander puts a Spotlight-style palette on top of any page. Search bookmarks, tabs, history, GitHub repos and your own services, and act on them without touching the mouse. Then make it yours: your commands, your keys, your look.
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
      <div className={item.whole ? `${styles.showcaseShot} ${styles.showcaseShotWhole}` : styles.showcaseShot}>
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
 * Renders example text where [brackets] mark the matched letters and
 * ~tildes~ strike through a result that does not match.
 */
function Marked({ text }: { text: string }): ReactNode {
  return (
    <>
      {text.split(/(\[[^\]]*\]|~[^~]*~)/).map((part, i) => {
        if (part.startsWith("[")) return <mark key={i}>{part.slice(1, -1)}</mark>;
        if (part.startsWith("~")) return <s key={i}>{part.slice(1, -1)}</s>;
        return part;
      })}
    </>
  );
}

/**
 * The smart search section after the hero: three cards, each showing what
 * was typed, the bookmark that comes first with its matched letters
 * marked, and a result that ranks lower or does not match.
 */
function SmartSearch(): ReactNode {
  return (
    <section className={styles.section}>
      <p className={`${styles.eyebrow} ${styles.center}`}>Smart search</p>
      <h2 className={styles.sectionTitle}>A few letters is enough</h2>
      <p className={styles.sectionText}>Type a few letters of any bookmark: its title, its address or the folder it is in. The one you meant comes first.</p>
      <div className={styles.searchGrid}>
        {SEARCH_EXAMPLES.map((ex) => (
          <div key={ex.query} className={styles.card}>
            <div className={styles.searchQuery}>
              <SearchIcon />
              {ex.query}
            </div>
            <div className={styles.searchArrow} aria-hidden>
              ↓
            </div>
            <div className={styles.searchResult}>
              <span className={styles.searchIcon} style={{ background: ex.iconColor }} aria-hidden>
                {ex.icon}
              </span>
              <span className={styles.searchText}>
                <span className={styles.searchTitle}>
                  <Marked text={ex.title} />
                </span>
                <span className={styles.searchUrl}>
                  <Marked text={ex.url} />
                </span>
              </span>
              <span className={styles.searchFolder}>
                <Marked text={ex.folder} />
              </span>
            </div>
            <p className={styles.searchOther}>
              <Marked text={ex.other} />
            </p>
            <h3>{ex.heading}</h3>
            <p>{ex.text}</p>
          </div>
        ))}
      </div>
      <p className={styles.sectionLink}>
        <Link to="/docs/search">How search works →</Link>
      </p>
    </section>
  );
}

/**
 * A small magnifying glass for the typed queries in the smart search cards.
 */
function SearchIcon(): ReactNode {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

/**
 * The section that shows how much can be set up: four tiles for commands,
 * keys, look and results, with a link to all settings.
 */
function Configure(): ReactNode {
  return (
    <section className={styles.sectionBottom}>
      <p className={`${styles.eyebrow} ${styles.center}`}>Configurable</p>
      <h2 className={styles.sectionTitle}>Set it up your way</h2>
      <p className={styles.sectionText}>Your commands, your keys, your look. Almost everything in the palette is a setting, and they all sync with your Chrome profile.</p>
      <div className={styles.configGrid}>
        {CONFIG_TILES.map((tile) => (
          <div key={tile.title} className={styles.card}>
            <span className={styles.configIcon} aria-hidden>
              {tile.icon}
            </span>
            <h3>{tile.title}</h3>
            <ul className={styles.configList}>
              {tile.items.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className={styles.sectionLink}>
        Settle in once, take it anywhere: export and import everything. <Link to="/docs/settings">All settings →</Link>
      </p>
    </section>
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
        <SmartSearch />
        <FeatureGrid />
        <section className={styles.section}>
          {SHOWCASES.map((item, i) => (
            <ShowcaseRow key={item.title} item={item} flip={i % 2 === 1} />
          ))}
        </section>
        <Configure />
        <PrivacyBand />
        <section className={styles.finalCta}>
          <Ctas />
        </section>
      </main>
    </Layout>
  );
}
