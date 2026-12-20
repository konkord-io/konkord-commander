import { spawn, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = join(ROOT, "website/static/img/screens");
const STORE_OUT = join(ROOT, "branding/store");
const STORE = process.argv.includes("--store");
const SOURCE_PORT = 8791;
const MOD = process.platform === "darwin" ? "Meta" : "Control";

const STORE_HEADLINES = {
  "1-search": ["Find any bookmark in a few keys", "Smart search across bookmarks, folders and favorites"],
  "2-actions": ["Act on it without the mouse", "<kbd>⌘K</kbd> to open, edit, copy, move or delete"],
  "3-commands": ["One palette, every source", "Tabs, history, GitHub repos and your own / commands"],
  "4-tabs": ["Jump to any open tab", "Search every window and tab group"],
  "5-custom-source": ["Bring your own sources", "Point a / command at any JSON endpoint"],
};

const SITES = {
  "acme.test": ["Acme — Build faster", "#cc5a36"],
  "dashboard.acme.test": ["Overview · Acme Dashboard", "#0969da"],
  "docs.acme.test": ["API reference · Acme Docs", "#8250df"],
  "status.acme.test": ["All systems operational · Acme Status", "#1a7f37"],
  "deploy.acme.test": ["Pipelines · Acme Platform", "#bf3989"],
  "design.acme.test": ["Components · Acme Design", "#d4a72c"],
  "octocat.test": ["Octocat's guide to Git", "#24292f"],
};

const STACK_PAGES = [
  ["https://docs.acme.test/guides/getting-started", "Getting started · Acme Docs"],
  ["https://deploy.acme.test/pipelines/api/runs/412", "api #412 passed · Acme Platform"],
  ["https://docs.acme.test/api/webhooks", "Webhooks · Acme Docs"],
  ["https://deploy.acme.test/pipelines/web/runs/98", "web #98 failed · Acme Platform"],
  ["https://deploy.acme.test/pipelines/api/runs/413", "api #413 running · Acme Platform"],
  ["https://docs.acme.test/api/authentication", "Authentication · Acme Docs"],
  ["https://deploy.acme.test/pipelines/web/runs/99", "web #99 passed · Acme Platform"],
  ["https://docs.acme.test/cli/install", "Install the CLI · Acme Docs"],
  ["https://deploy.acme.test/pipelines/api/runs/414", "api #414 passed · Acme Platform"],
];
const GITHUB_REPOS = [
  [
    "acme",
    "Organization",
    [
      ["web", "The Acme web app", 2, true],
      ["api", "Public API and webhooks", 5, true],
      ["web-components", "Shared UI components for the web app", 26, false],
      ["design-tokens", "Colours, spacing and type for every Acme app", 50, false],
      ["mobile", "iOS and Android apps", 74, true],
      ["infra", "Terraform for the Acme platform", 120, true],
    ],
  ],
  [
    "octocat",
    "User",
    [
      ["webhooks-demo", "Example webhook receiver", 300, false],
      ["hello-world", "My first repository on GitHub", 900, false],
      ["dotfiles", "Shell and editor settings", 1500, false],
    ],
  ],
];
const STACK_RULES = [
  { name: "Pipelines", pattern: "deploy\\.acme\\.test/pipelines/([^/]+)/", match: "regex" },
  { name: "Acme Docs", pattern: "docs.acme.test/", match: "prefix" },
];

/**
 * Builds the sample page for one made-up address: the page's own title when
 * it is one of the stacked history pages, otherwise its site's title, and a
 * round favicon in the site's colour so the palette shows real site icons.
 */
function samplePage(url) {
  const host = new URL(url).hostname;
  const [siteTitle, colour] = SITES[host] ?? SITES["acme.test"];
  const title = STACK_PAGES.find(([u]) => u === url)?.[1] ?? siteTitle;
  const icon = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="${colour}"/><circle cx="16" cy="16" r="7" fill="#fff" opacity=".9"/></svg>`)}`;
  return SAMPLE_PAGE.replace("<title></title>", `<title>${title}</title><link rel="icon" href="${icon}">`);
}

const SAMPLE_PAGE = `<!doctype html><html><head><meta charset="utf-8"><title></title><style>
body{margin:0;font:16px/1.5 -apple-system,system-ui,sans-serif;background:#f6f4f1;color:#1f2328}
header{display:flex;align-items:center;gap:12px;padding:18px 48px;background:#1f2328;color:#fff}
header b{font-size:20px}header nav{margin-left:auto;display:flex;gap:28px;color:#c9d1d9}
.dot{width:26px;height:26px;border-radius:50%;background:#cc5a36}
main{padding:72px 48px}h1{font:700 64px/1.05 Georgia,serif;margin:0 0 16px}
p.lead{font-size:22px;color:#57606a;max-width:640px}.btn{display:inline-block;margin-top:24px;padding:14px 26px;border-radius:10px;background:#0969da;color:#fff;font-weight:700}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:28px;margin-top:64px}
.card{height:220px;border-radius:16px}.c1{background:#7aa2f7}.c2{background:#e0a458}.c3{background:#6cc4a1}
</style></head><body><header><span class="dot"></span><b>acme.test</b><nav><span>Products</span><span>Docs</span><span>Pricing</span><span>Blog</span></nav></header>
<main><h1>Build faster with Acme</h1><p class="lead">Everything your team needs to ship, in one place. Start in minutes, scale to millions.</p><span class="btn">Get started</span>
<div class="cards"><div class="card c1"></div><div class="card c2"></div><div class="card c3"></div></div></main></body></html>`;

const BOOKMARKS = {
  Work: [
    ["Acme Dashboard", "https://dashboard.acme.test/"],
    ["Acme API reference", "https://docs.acme.test/api"],
    ["Acme status", "https://status.acme.test/"],
    ["Acme Platform", [
      ["Deploys – Acme Platform", "https://deploy.acme.test/pipelines"],
      ["Acme design system", "https://design.acme.test/components"],
      ["Acme runbooks", "https://docs.acme.test/runbooks"],
    ]],
  ],
  Reading: [
    ["Octocat's guide to Git", "https://octocat.test/guides/git"],
    ["Release notes – Acme CLI", "https://docs.acme.test/cli/releases"],
    ["Acme engineering blog", "https://acme.test/blog"],
  ],
};

const FAVORITES = [
  ["Acme Dashboard", "https://dashboard.acme.test/"],
  ["Acme API reference", "https://docs.acme.test/api"],
  ["Deploys – Acme Platform", "https://deploy.acme.test/pipelines"],
  ["Acme design system", "https://design.acme.test/components"],
  ["Octocat's guide to Git", "https://octocat.test/guides/git"],
];

const RECENT_BOOKMARKS = ["https://acme.test/blog", "https://docs.acme.test/cli/releases", "https://status.acme.test/"];

/**
 * Lists every bookmark of BOOKMARKS as [title, url], also those in
 * subfolders.
 */
function allBookmarks(items = Object.values(BOOKMARKS).flat()) {
  return items.flatMap(([title, rest]) => (Array.isArray(rest) ? allBookmarks(rest) : [[title, rest]]));
}

/**
 * Builds the extension into a fresh temporary folder, running pnpm from the
 * workspace root, and returns a copy that may reach any site so the palette
 * can be injected into the sample pages.
 */
function buildExtension(scratch) {
  const dist = join(scratch, "dist");
  const result = spawnSync("pnpm", ["build"], { cwd: ROOT, stdio: "inherit", env: { ...process.env, KONKORD_OUT_DIR: dist } });
  if (result.status !== 0) throw new Error("Extension build failed");
  const ext = join(scratch, "ext");
  cpSync(dist, ext, { recursive: true });
  const manifest = JSON.parse(readFileSync(join(ext, "manifest.json"), "utf8"));
  manifest.host_permissions = ["<all_urls>"];
  writeFileSync(join(ext, "manifest.json"), JSON.stringify(manifest));
  return ext;
}

/**
 * Starts the example custom source on a spare port and resolves once it
 * listens; the caller stops it with kill().
 */
function startSource() {
  const child = spawn(process.execPath, [join(ROOT, "examples/custom-source/server.mjs")], { env: { ...process.env, PORT: String(SOURCE_PORT) } });
  return new Promise((resolveStart, reject) => {
    child.stdout.on("data", (d) => String(d).includes("source on") && resolveStart(child));
    child.on("exit", (code) => reject(new Error(`Example source exited with ${code}`)));
  });
}

/**
 * Fills the profile with made-up bookmarks, commands and settings through
 * the extension's service worker.
 */
async function seed(sw) {
  await sw.evaluate(
    async ({ bookmarks, favorites, recents, port, repos }) => {
      const folders = {};
      const idsByUrl = {};
      const fill = async (parentId, items) => {
        for (const [title, rest] of items) {
          if (Array.isArray(rest)) {
            const sub = await chrome.bookmarks.create({ parentId, title });
            await fill(sub.id, rest);
          } else {
            idsByUrl[rest] = (await chrome.bookmarks.create({ parentId, title, url: rest })).id;
          }
        }
      };
      for (const [name, items] of Object.entries(bookmarks)) {
        const folder = await chrome.bookmarks.create({ parentId: "1", title: name });
        folders[name] = folder.id;
        await fill(folder.id, items);
      }
      const now = Date.now();
      await chrome.storage.sync.set(
        Object.fromEntries(favorites.map(([title, url], i) => [`fav:url:${url}`, { title, at: now + i, order: now + i, url }])),
      );
      await chrome.storage.local.set({
        recentBookmarkOpens: recents.map((url, i) => ({ id: idsByUrl[url], openedAt: now - (i + 1) * 3_600_000 })),
      });
      await chrome.storage.sync.set({
        settings: { theme: "dark", accent: "graphite", showUrl: true, showFolder: true },
        commands: [
          { id: "work", prefix: "w", label: "Work", type: "bookmarks", bookmarks: { folderIds: [folders.Work], grouped: false }, shortcut: "Meta+1" },
          { id: "gha", prefix: "gha", label: "Acme repos", type: "github", github: { owners: ["acme", "octocat"], includeArchived: false, refresh: "hour" }, shortcut: "Meta+2" },
          { id: "ops", prefix: "ops", label: "Acme Ops", type: "custom", custom: { url: `http://localhost:${port}/konkord` } },
        ],
      });
      const ghToken = { token: "sample-token", login: "octocat", method: "token" };
      await chrome.storage.local.set({
        githubTokens: { gha: { acme: ghToken, octocat: ghToken }, ops: { source: { token: "dev-token", login: "", method: "token" } } },
      });
      for (const [owner, ownerType, list] of repos) {
        const summaries = list.map(([name, description, hoursAgo, isPrivate]) => ({
          fullName: `${owner}/${name}`,
          description,
          private: isPrivate,
          archived: false,
          fork: false,
          pushedAt: new Date(now - hoursAgo * 3_600_000).toISOString(),
        }));
        await chrome.storage.local.set({ [`ghRepos:gha:${owner}`]: { fetchedAt: now, repos: summaries, ownerType } });
      }
    },
    { bookmarks: BOOKMARKS, favorites: FAVORITES, recents: RECENT_BOOKMARKS, port: SOURCE_PORT, repos: GITHUB_REPOS },
  );
}

/**
 * Opens a sample page, shows the palette on it as the shortcut would, and
 * types the given text into the search field. Every shot but the hero uses
 * a narrower window, so the palette fills most of the image.
 */
async function openPalette(ctx, sw, url, query, wide = false, height = 600) {
  const page = await ctx.newPage();
  if (!wide) await page.setViewportSize({ width: 900, height });
  await page.goto(url);
  const tabId = await sw.evaluate(async (u) => (await chrome.tabs.query({ url: u }))[0].id, url);
  await sw.evaluate((id) => chrome.scripting.executeScript({ target: { tabId: id }, files: ["content.js"] }), tabId);
  await page.waitForTimeout(500);
  if (query) await page.keyboard.type(query, { delay: 15 });
  await page.waitForTimeout(700);
  return page;
}

/**
 * Visits every bookmarked page once so Chrome stores their favicons, then
 * closes the start tab and the visits.
 */
async function visitAll(ctx) {
  const start = ctx.pages();
  const page = await ctx.newPage();
  for (const [, url] of allBookmarks()) {
    await page.goto(url);
    await page.waitForTimeout(250);
  }
  await page.close();
  for (const p of start) await p.close();
}

/**
 * Opens the sample tabs: two tab groups ("Acme" and "Reference"), a favorite
 * tab and a few plain ones, and notes the tabs switched to so /tabs shows
 * Favorites and Recents. Returns the pages, for closing afterwards.
 */
async function openSampleTabs(ctx, sw) {
  const urls = [
    "https://dashboard.acme.test/",
    "https://design.acme.test/components",
    "https://status.acme.test/",
    "https://docs.acme.test/cli/releases",
    "https://octocat.test/guides/git",
    "https://acme.test/blog",
  ];
  const pages = [];
  for (const url of urls) {
    const tab = await ctx.newPage();
    await tab.goto(url);
    pages.push(tab);
  }
  await sw.evaluate(async (list) => {
    const ids = [];
    for (const url of list) ids.push((await chrome.tabs.query({ url }))[0].id);
    const acme = await chrome.tabs.group({ tabIds: [ids[0], ids[1]] });
    await chrome.tabGroups.update(acme, { title: "Acme", color: "purple" });
    const reference = await chrome.tabs.group({ tabIds: [ids[2], ids[3]] });
    await chrome.tabGroups.update(reference, { title: "Reference", color: "green" });
    const now = Date.now();
    await chrome.storage.session.set({
      recentTabs: [ids[5], ids[3], ids[2]].map((tabId, i) => ({ tabId, at: now - (i + 1) * 120_000 })),
    });
  }, urls);
  return pages;
}

/**
 * Closes the sample tabs.
 */
async function closeSampleTabs(pages) {
  for (const tab of pages) await tab.close();
}

/**
 * Takes every screenshot the site uses and saves them to static/img/screens.
 */
async function shoot(ctx, sw) {
  const save = (page, name) => page.screenshot({ path: join(OUT, `${name}.png`) });
  const press = async (page, key, times = 1) => {
    for (let i = 0; i < times; i++) await page.keyboard.press(key);
    await page.waitForTimeout(300);
  };

  let page = await openPalette(ctx, sw, "https://acme.test/", "acme", true);
  await save(page, "hero");
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(ROOT, "website/static/img/social-card.png") });
  await page.close();

  page = await openPalette(ctx, sw, "https://acme.test/", "acme dash");
  await page.keyboard.press(`${MOD}+KeyK`);
  await page.waitForTimeout(500);
  await save(page, "actions");
  await page.close();

  page = await openPalette(ctx, sw, "https://acme.test/", "/");
  await save(page, "commands");
  await page.close();

  page = await openPalette(ctx, sw, "https://acme.test/", "", false, 1000);
  await save(page, "favorites");
  await page.close();

  page = await openPalette(ctx, sw, "https://acme.test/", "/gha web", false, 600);
  await save(page, "github");
  await page.close();

  page = await openPalette(ctx, sw, "https://acme.test/", "api");
  await save(page, "search");
  await page.close();

  page = await openPalette(ctx, sw, "https://acme.test/", "/w ", false, 700);
  await press(page, "ArrowDown", 7);
  await press(page, "Enter");
  await save(page, "folders");
  await page.close();

  const tabs = await openSampleTabs(ctx, sw);
  page = await openPalette(ctx, sw, "https://acme.test/", "/tabs ", false, 1300);
  await save(page, "tabs");
  await page.close();

  page = await openPalette(ctx, sw, "https://acme.test/", "/tabs ", false, 1000);
  await press(page, "ArrowDown", 3);
  await press(page, "Shift+ArrowDown", 2);
  await save(page, "picks");
  await page.close();

  page = await openPalette(ctx, sw, "https://acme.test/", "/tabs ", false, 700);
  await press(page, "ArrowDown", 6);
  await page.keyboard.press(`${MOD}+KeyK`);
  await page.waitForTimeout(500);
  await save(page, "container-actions");
  await page.close();
  await closeSampleTabs(tabs);

  page = await openPalette(ctx, sw, "https://acme.test/", "/ops ");
  await page.waitForTimeout(800);
  await save(page, "custom-source");
  await page.close();

  await shootStacks(ctx, sw, save, press);
  await shootSettings(ctx, sw);
  await shootAccents(ctx, sw);
}

/**
 * Visits the stacked sample pages, adds a prefix stack and a regular
 * expression stack that makes one stack per pipeline, and takes /history
 * with the first stack opened in place.
 */
async function shootStacks(ctx, sw, save, press) {
  const visit = await ctx.newPage();
  for (const [url] of STACK_PAGES) {
    await visit.goto(url);
    await visit.waitForTimeout(250);
  }
  await visit.close();
  await sw.evaluate(async (rules) => {
    const { settings } = await chrome.storage.sync.get("settings");
    await chrome.storage.sync.set({ settings: { ...settings, historyStacks: rules } });
  }, STACK_RULES);
  const page = await openPalette(ctx, sw, "https://acme.test/", "/history ", false, 900);
  await press(page, "ArrowRight");
  await save(page, "stacks");
  await page.close();
}

/**
 * Runs /settings glow in the palette and takes the settings page it opens,
 * with the sidebar and the setting that flashes.
 */
async function shootSettings(ctx, sw) {
  const page = await openPalette(ctx, sw, "https://acme.test/", "/settings glow");
  const opened = ctx.waitForEvent("page");
  await page.keyboard.press("Enter");
  const options = await opened;
  await options.setViewportSize({ width: 1200, height: 1150 });
  await options.waitForTimeout(600);
  await options.screenshot({ path: join(OUT, "settings.png") });
  await options.close();
  await page.close();
}

/**
 * Composes one Chrome Web Store screenshot around a palette panel captured
 * at 2×: the website's dark background with its coral glow, the shot's
 * headline and subline from STORE_HEADLINES centred on top, and the panel
 * large below. Saved exactly 1280 × 800 at 1× as JPEG, so it has no alpha
 * channel.
 */
async function composeStoreShot(ctx, panel, name) {
  const [headline, subline] = STORE_HEADLINES[name];
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
    html,body{margin:0;width:1280px;height:800px;overflow:hidden}
    body{display:flex;flex-direction:column;align-items:center;padding-top:54px;box-sizing:border-box;
      background:radial-gradient(ellipse 80% 70% at 50% 70%,rgba(204,90,54,.55),transparent 70%),radial-gradient(ellipse 40% 30% at 50% 8%,rgba(204,90,54,.18),transparent 70%),#0d0d10;
      font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","Segoe UI",system-ui,sans-serif;color:#f2f2f2;text-align:center}
    h1{margin:0;font-size:46px;font-weight:700;letter-spacing:-.02em}
    p{margin:12px 0 0;font-size:20px;color:#b9b4ae}
    kbd{display:inline-block;border:1px solid currentColor;border-radius:6px;padding:0 7px;font:inherit;font-size:.8em;opacity:.8}
    img{display:block;margin-top:38px;max-width:800px;max-height:530px;object-fit:contain;object-position:top;border-radius:16px;
      box-shadow:0 30px 80px rgba(0,0,0,.67),0 0 0 1px rgba(255,255,255,.08)}
  </style><h1>${headline}</h1><p>${subline}</p><img src="data:image/png;base64,${panel.toString("base64")}">`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(STORE_OUT, `${name}.jpg`), type: "jpeg", quality: 92, scale: "css" });
  await page.close();
}

/**
 * Takes the five Chrome Web Store screenshots, numbered in the order the
 * listing shows them: captures the palette panel of each scene on its own
 * at 2× and composes it into a branded 1280 × 800 image with a headline
 * (see composeStoreShot).
 */
async function shootStore(ctx, sw) {
  mkdirSync(STORE_OUT, { recursive: true });
  const save = async (page, name) => {
    const frame = page.frames().find((f) => f.url().includes("palette.html"));
    const panel = await frame.locator(".bp-panel").screenshot({ omitBackground: true });
    await composeStoreShot(ctx, panel, name);
  };

  let page = await openPalette(ctx, sw, "https://acme.test/", "acme", true);
  await save(page, "1-search");
  await page.close();

  page = await openPalette(ctx, sw, "https://acme.test/", "acme dash", true);
  await page.keyboard.press(`${MOD}+KeyK`);
  await page.waitForTimeout(500);
  await save(page, "2-actions");
  await page.close();

  page = await openPalette(ctx, sw, "https://acme.test/", "/", true);
  await save(page, "3-commands");
  await page.close();

  const tabs = await openSampleTabs(ctx, sw);
  page = await openPalette(ctx, sw, "https://acme.test/", "/tabs ", true);
  await save(page, "4-tabs");
  await page.close();
  await closeSampleTabs(tabs);

  page = await openPalette(ctx, sw, "https://acme.test/", "/ops ", true);
  await page.waitForTimeout(800);
  await save(page, "5-custom-source");
  await page.close();
}

/**
 * Renders the store's 440 × 280 small promo tile: the logo, the name and
 * the ⌘⇧K keys on the website's dark background with its coral glow.
 */
async function shootPromoTile(ctx) {
  const logo = readFileSync(join(ROOT, "branding/logo.png")).toString("base64");
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 440, height: 280 });
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
    html,body{margin:0;width:440px;height:280px;overflow:hidden}
    body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;
      background:radial-gradient(ellipse 70% 60% at 50% 38%,rgba(204,90,54,.42),transparent 72%),#0d0d10;
      font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","Segoe UI",system-ui,sans-serif;color:#f4efeb}
    img{width:84px;height:84px;border-radius:20px;box-shadow:0 10px 30px rgba(0,0,0,.5)}
    h1{margin:0;font-size:31px;font-weight:700;letter-spacing:-.02em}
    .keys{display:flex;gap:7px}
    kbd{display:flex;align-items:center;justify-content:center;min-width:34px;height:34px;padding:0 8px;box-sizing:border-box;
      font:600 17px/1 inherit;font-family:inherit;color:#f4efeb;border:1px solid rgba(255,255,255,.18);border-bottom-width:3px;
      border-radius:8px;background:linear-gradient(180deg,rgba(255,255,255,.1),rgba(255,255,255,.03))}
  </style><img src="data:image/png;base64,${logo}"><h1>Konkord Commander</h1><div class="keys"><kbd>⌘</kbd><kbd>⇧</kbd><kbd>K</kbd></div>`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(STORE_OUT, "promo-tile-440x280.jpg"), type: "jpeg", quality: 95, scale: "css" });
  await page.close();
}

/**
 * Renders the store's 1400 × 560 marquee tile, used if the item is picked
 * for the homepage carousel: logo beside the name and the ⌘⇧K keys on the
 * same dark background and coral glow as the small tile.
 */
async function shootMarquee(ctx) {
  const logo = readFileSync(join(ROOT, "branding/logo.png")).toString("base64");
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1400, height: 560 });
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
    html,body{margin:0;width:1400px;height:560px;overflow:hidden}
    body{display:flex;align-items:center;justify-content:center;gap:64px;
      background:radial-gradient(ellipse 55% 75% at 50% 50%,rgba(204,90,54,.40),transparent 72%),#0d0d10;
      font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","Segoe UI",system-ui,sans-serif;color:#f4efeb}
    img{width:220px;height:220px;border-radius:50px;box-shadow:0 20px 60px rgba(0,0,0,.5)}
    .text{display:flex;flex-direction:column;gap:30px}
    h1{margin:0;font-size:84px;font-weight:700;letter-spacing:-.025em}
    .keys{display:flex;gap:14px}
    kbd{display:flex;align-items:center;justify-content:center;min-width:72px;height:72px;padding:0 16px;box-sizing:border-box;
      font-weight:600;font-size:36px;font-family:inherit;color:#f4efeb;border:2px solid rgba(255,255,255,.18);border-bottom-width:5px;
      border-radius:16px;background:linear-gradient(180deg,rgba(255,255,255,.1),rgba(255,255,255,.03))}
  </style><img src="data:image/png;base64,${logo}"><div class="text"><h1>Konkord Commander</h1><div class="keys"><kbd>⌘</kbd><kbd>⇧</kbd><kbd>K</kbd></div></div>`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(STORE_OUT, "marquee-1400x560.jpg"), type: "jpeg", quality: 95, scale: "css" });
  await page.close();
}

/**
 * Shows the settings preview in four accent pairs and lays the four
 * captures out as one 2 × 2 image.
 */
async function shootAccents(ctx, sw) {
  const extId = new URL(sw.url()).host;
  const opt = await ctx.newPage();
  await opt.setViewportSize({ width: 900, height: 1000 });
  await opt.goto(`chrome-extension://${extId}/options.html#appearance`);
  const shots = [];
  for (const [accent, theme] of [["graphite", "dark"], ["ocean", "dark"], ["dusk", "dark"], ["forest", "light"]]) {
    await sw.evaluate(async (s) => chrome.storage.sync.set({ settings: { ...(await chrome.storage.sync.get("settings")).settings, ...s } }), { accent, theme });
    await opt.waitForTimeout(400);
    const file = join(OUT, `_accent-${accent}.png`);
    await opt.locator("#preview").screenshot({ path: file });
    shots.push(file);
  }
  await opt.close();
  const sheet = await ctx.newPage();
  await sheet.setViewportSize({ width: 1400, height: 900 });
  const imgs = shots.map((f) => `<img src="data:image/png;base64,${readFileSync(f).toString("base64")}">`).join("");
  await sheet.setContent(`<style>body{margin:0;padding:24px;background:#0d0d10;display:grid;grid-template-columns:1fr 1fr;gap:20px}img{width:100%;border-radius:14px}</style>${imgs}`);
  await sheet.waitForTimeout(300);
  await sheet.screenshot({ path: join(OUT, "accents.png"), fullPage: true });
  await sheet.close();
  for (const f of shots) rmSync(f);
}

/**
 * Runs the whole capture and always stops the example source and removes
 * the temporary build and browser profile, even when a step fails.
 */
async function main() {
  const scratch = mkdtempSync(join(tmpdir(), "konkord-shots-"));
  let source;
  let ctx;
  try {
    const ext = buildExtension(scratch);
    source = await startSource();
    ctx = await chromium.launchPersistentContext(join(scratch, "profile"), {
      channel: "chromium",
      headless: true,
      colorScheme: "dark",
      viewport: STORE ? { width: 1280, height: 800 } : { width: 1280, height: 760 },
      deviceScaleFactor: 2,
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, "--force-device-scale-factor=2"],
    });
    await ctx.route(/^https:\/\/([a-z]+\.)?(acme|octocat)\.test\//, (route) =>
      route.fulfill({ contentType: "text/html; charset=utf-8", body: samplePage(route.request().url()) }),
    );
    const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker"));
    await seed(sw);
    await visitAll(ctx);
    if (STORE) {
      await shootStore(ctx, sw);
      await shootPromoTile(ctx);
      await shootMarquee(ctx);
    }
    else await shoot(ctx, sw);
    console.log(`Screenshots saved to ${STORE ? STORE_OUT : OUT}`);
  } finally {
    await ctx?.close();
    source?.kill();
    rmSync(scratch, { recursive: true, force: true });
  }
}

await main();
