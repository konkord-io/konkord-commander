import { matchFields, splitTerms } from "../../../../src/shared/fuzzy";

interface Bookmark {
  title: string;
  url: string;
  folder: string;
  color: string;
  favorite?: boolean;
}

interface Folder {
  title: string;
  holds: string;
  folder: string;
}

interface Repo {
  name: string;
  description: string;
  pushed: string;
  archived?: boolean;
}

export interface DemoElements {
  query: HTMLElement;
  chip: HTMLElement;
  list: HTMLElement;
  footer: HTMLElement;
  caption: HTMLElement;
  progress: HTMLElement;
}

interface DemoState {
  query: string;
  stackOpen: boolean;
  inOrg: boolean;
}

interface Scene {
  text: string;
  run: (player: DemoPlayer) => Promise<void>;
}

const BOOKMARKS: Bookmark[] = [
  { title: "Inbox", url: "https://mail.example.com/inbox", folder: "Bookmarks bar", color: "#2563eb", favorite: true },
  { title: "Team calendar", url: "https://calendar.example.com/team", folder: "Bookmarks bar / Work", color: "#0d9488", favorite: true },
  { title: "Weeknight pasta", url: "https://cooking.example.com/weeknight-pasta", folder: "Bookmarks bar / Recipes", color: "#b45309", favorite: true },
  { title: "Pull requests", url: "https://github.com/pulls", folder: "Bookmarks bar / Work", color: "#24292f", favorite: true },
  { title: "Wikipedia", url: "https://www.wikipedia.org/", folder: "Bookmarks bar", color: "#52525b" },
  { title: "Wikipedia: Featured articles", url: "https://en.wikipedia.org/wiki/Wikipedia:Featured_articles", folder: "Other bookmarks / Reading", color: "#52525b" },
  { title: "Blender Fusion Elite", url: "https://shop.example.com/blender-fusion-elite", folder: "Other bookmarks / Kitchen", color: "#7c3aed" },
  { title: "Best French espresso beans", url: "https://coffee.example.com/espresso", folder: "Other bookmarks / Kitchen", color: "#78350f" },
  { title: "Buffet ideas", url: "https://party.example.com/buffet", folder: "Other bookmarks / Party", color: "#db2777" },
  { title: "Bread recipes", url: "https://bakery.example.com/recipes", folder: "Bookmarks bar / Recipes", color: "#b45309" },
  { title: "Billing dashboard", url: "https://dashboards.example.com/billing", folder: "Bookmarks bar / Work / Dashboards", color: "#dc2626" },
  { title: "Trip to Lisbon – packing list", url: "https://notes.example.com/lisbon-packing", folder: "Other bookmarks / Travel", color: "#0891b2" },
  { title: "Design review notes", url: "https://docs.example.com/design-review", folder: "Bookmarks bar / Work", color: "#ca8a04" },
];

const RECENTS = [BOOKMARKS[10], BOOKMARKS[11], BOOKMARKS[4]];

const FOLDERS: Folder[] = [
  { title: "Recipes", holds: "8 bookmarks · 1 folder", folder: "Bookmarks bar" },
  { title: "Travel", holds: "6 bookmarks", folder: "Other bookmarks" },
  { title: "Work", holds: "24 bookmarks · 3 folders", folder: "Bookmarks bar" },
];

const REPOS: Repo[] = [
  { name: "octo-org/web", description: "The public website", pushed: "2 h ago" },
  { name: "octo-org/web-components", description: "Shared UI components", pushed: "yesterday" },
  { name: "octocat/webhooks-demo", description: "Receive GitHub webhooks in 20 lines", pushed: "3 days ago" },
  { name: "octo-org/api", description: "Public REST API", pushed: "1 h ago" },
  { name: "octo-org/web-legacy", description: "Old site, read-only", pushed: "2 years ago", archived: true },
  { name: "octo-org/mobile", description: "iOS and Android app", pushed: "5 h ago" },
  { name: "octo-org/infra", description: "Terraform and deploy scripts", pushed: "4 h ago" },
];

const FOOTERS = {
  bookmarks: [["↵", "New tab"], ["⌘↵", "Same tab"], ["⌘K", "Actions"]],
  actions: [["↵", "Run"], ["esc", "Back"]],
  tabs: [["↵", "Switch"], ["⌘K", "Actions"], ["⇧↑↓", "Pick"]],
  history: [["↵", "Open"], ["→", "Open stack"], ["⌘K", "Actions"]],
  github: [["↵", "Open"], ["→", "Enter org"], ["⌘K", "Issues, pulls, Actions"]],
} as const;

const ARCHIVED_PENALTY = 12;
const PACE = 1.5;
const CAPTION_FADE_MS = 350;
const KEY_MS = 120;
const KEY_JITTER_MS = 80;

/**
 * Escapes text for use inside HTML.
 */
function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Wraps the matched positions of a text in <b>, the way the palette marks
 * what you typed.
 */
function marked(text: string, positions: number[] = []): string {
  const hits = new Set(positions);
  let out = "";
  let open = false;
  for (let i = 0; i < text.length; i++) {
    const hit = hits.has(i);
    if (hit && !open) out += "<b>";
    if (!hit && open) out += "</b>";
    open = hit;
    out += esc(text[i]);
  }
  return open ? `${out}</b>` : out;
}

/**
 * Drops the scheme and trailing slash of an address, as the palette shows it.
 */
function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

/**
 * A group header such as "Favorites 4".
 */
function group(name: string, count?: number): string {
  return `<div class="kd-group">${esc(name)}${count == null ? "" : `<span>${count}</span>`}</div>`;
}

/**
 * One palette row: an icon, a title with a second line, and info on the right.
 */
function row(opts: { icon: string; title: string; sub?: string; info?: string; selected?: boolean; extra?: string }): string {
  const cls = ["kd-row", opts.selected ? "kd-sel" : "", opts.extra ?? ""].filter(Boolean).join(" ");
  return `<div class="${cls}">${opts.icon}<div class="kd-text"><div class="kd-title">${opts.title}</div>${opts.sub ? `<div class="kd-sub">${opts.sub}</div>` : ""}</div>${opts.info ? `<div class="kd-info">${opts.info}</div>` : ""}</div>`;
}

/**
 * A round site icon in the site's colour, with a star for favorites.
 */
function siteIcon(color: string, favorite = false): string {
  return `<div class="kd-icon kd-site" style="background:${color}">${favorite ? '<span class="kd-star">★</span>' : ""}</div>`;
}

/**
 * The icon of a folder, stack or org.
 */
function glyph(symbol: string): string {
  return `<div class="kd-icon kd-glyph">${symbol}</div>`;
}

/**
 * A bookmark row, with the matched letters marked in its title, address and
 * folder.
 */
function bookmarkRow(b: Bookmark, selected: boolean, positions: number[][] = [[], [], []]): string {
  const short = shortUrl(b.url);
  const prefix = b.url.indexOf(short);
  const urlHits = positions[1].map((p) => p - prefix).filter((p) => p >= 0 && p < short.length);
  return row({ icon: siteIcon(b.color, b.favorite), title: marked(b.title, positions[0]), sub: marked(shortUrl(b.url), urlHits), info: marked(b.folder, positions[2]), selected });
}

/**
 * What the palette shows before you type: favorites, then recents.
 */
function home(): string {
  const favs = BOOKMARKS.filter((b) => b.favorite);
  return group("Favorites", favs.length) + favs.map((b, i) => bookmarkRow(b, i === 0)).join("") + group("Recents", RECENTS.length) + RECENTS.map((b) => bookmarkRow(b, false)).join("");
}

/**
 * Searches the sample bookmarks and folders with the extension's own
 * matcher and weights: matching folders first, then favorites, then the
 * rest, best match first.
 */
function bookmarks(query: string): string {
  const terms = splitTerms(query);
  if (terms.length === 0) return home();
  const folders = FOLDERS.map((f) => ({ f, m: matchFields(terms, [{ text: f.title, weight: 1 }, { text: f.folder, weight: 0.45 }]) })).filter((x) => x.m && x.m.positions[0].length > 0);
  const hits = BOOKMARKS.map((b) => ({ b, m: matchFields(terms, [{ text: b.title, weight: 1 }, { text: b.url, weight: 0.8 }, { text: b.folder, weight: 0.45 }]) }))
    .filter((x) => x.m)
    .sort((x, y) => Number(!!y.b.favorite) - Number(!!x.b.favorite) || (y.m?.score ?? 0) - (x.m?.score ?? 0));
  if (hits.length === 0 && folders.length === 0) return '<div class="kd-empty">No bookmarks match</div>';
  let out = "";
  let first = true;
  if (folders.length) {
    out += group("Folders", folders.length);
    for (const x of folders) {
      out += row({ icon: glyph("▰"), title: marked(x.f.title, x.m?.positions[0]), sub: x.f.holds, info: `${x.f.folder} ›`, selected: first });
      first = false;
    }
  }
  const favs = hits.filter((x) => x.b.favorite);
  const rest = hits.filter((x) => !x.b.favorite);
  if (favs.length && (folders.length || rest.length)) out += group("Favorites", favs.length);
  for (const x of favs) {
    out += bookmarkRow(x.b, first, x.m?.positions);
    first = false;
  }
  if (rest.length && (folders.length || favs.length)) out += group("Bookmarks", rest.length);
  for (const x of rest.slice(0, 6)) {
    out += bookmarkRow(x.b, first, x.m?.positions);
    first = false;
  }
  return out;
}

/**
 * The ⌘K actions for the bookmark found with BFE.
 */
function actions(): string {
  const act = (label: string, symbol: string, keys = "", selected = false, danger = false): string =>
    row({ icon: glyph(symbol), title: label, info: keys, selected, extra: danger ? "kd-danger" : "" });
  return group("Actions for “Blender Fusion Elite”") + act("Open in new tab", "↗", "↵", true) + act("Copy URL", "⧉") + act("Edit bookmark", "✎") + act("Move to folder…", "▰") + act("Add to favorites", "☆", "⇧⌘S") + act("Delete", "⌫", "", false, true);
}

/**
 * /tabs: recents first, then the tabs of each window.
 */
function tabs(): string {
  const tab = (title: string, url: string, color: string, info = "", selected = false): string => row({ icon: siteIcon(color), title: esc(title), sub: esc(url), info, selected });
  return (
    group("Recents", 2) +
    tab("Billing dashboard", "dashboards.example.com/billing", "#dc2626", "Window 2 · 2 min ago", true) +
    tab("Inbox", "mail.example.com/inbox", "#2563eb", "This window · 5 min ago") +
    group("This window", 4) +
    tab("Design review notes", "docs.example.com/design-review", "#ca8a04", "Current") +
    tab("Pull requests", "github.com/pulls", "#24292f") +
    tab("Weeknight pasta", "cooking.example.com/weeknight-pasta", "#b45309") +
    group("Window 2", 3) +
    tab("Trip to Lisbon – packing list", "notes.example.com/lisbon-packing", "#0891b2")
  );
}

/**
 * /history: pages by day, with runs and pages folded into stacks; typing
 * "pipe" keeps the matching pages, and the first stack can be opened.
 */
function history(query: string, stackOpen: boolean): string {
  const page = (title: string, url: string, info: string, selected = false, indent = false): string =>
    row({ icon: siteIcon("#bf3989"), title, sub: url, info, selected, extra: indent ? "kd-indent" : "" });
  const stack = (title: string, sub: string, info: string, selected = false): string => row({ icon: glyph("❏"), title, sub, info, selected, extra: "kd-stack" });
  if (!query.trim()) {
    return (
      group("Today", 18) +
      row({ icon: siteIcon("#24292f"), title: "Pull requests", sub: "github.com/pulls", info: "10:42", selected: true }) +
      stack("Pipelines · api", "5 pages · api #414 passed on top", "10:31") +
      row({ icon: siteIcon("#dc2626"), title: "Billing dashboard", sub: "dashboards.example.com/billing", info: "09:58" }) +
      stack("Docs · Payments", "4 pages · Webhooks on top", "09:20") +
      group("Yesterday", 31) +
      row({ icon: siteIcon("#0891b2"), title: "Flight check-in", sub: "air.example.com/check-in", info: "21:14" })
    );
  }
  const hit = (text: string): string => esc(text).replace(/(pipe)/i, "<b>$1</b>");
  let out = group("Today", 2) + stack(hit("Pipelines · api"), "3 of 5 pages match · api #414 passed on top", "10:31", !stackOpen);
  if (stackOpen) {
    out +=
      page(`api #414 passed · ${hit("Pipelines")}`, `ci.example.com/${hit("pipelines")}/api/runs/414`, "10:31", true, true) +
      page(`api #413 running · ${hit("Pipelines")}`, `ci.example.com/${hit("pipelines")}/api/runs/413`, "10:12", false, true) +
      page(`api #412 passed · ${hit("Pipelines")}`, `ci.example.com/${hit("pipelines")}/api/runs/412`, "09:47", false, true);
  }
  return out + stack(hit("Pipelines · web"), "2 pages · web #99 passed on top", "09:05") + group("Yesterday", 1) + page(`Deploy ${hit("pipeline")} settings`, "ci.example.com/settings/deploy", "17:30");
}

/**
 * A repo row, with "archived" on archived repos.
 */
function repoRow(r: Repo, selected: boolean, positions: number[][] = [[], []], short = false): string {
  const name = short ? r.name.split("/")[1] : r.name;
  const title = marked(name, short ? [] : positions[0]) + (r.archived ? ' <span class="kd-tag">archived</span>' : "");
  return row({ icon: glyph("⌥"), title, sub: marked(r.description, positions[1]), info: `pushed ${r.pushed}`, selected });
}

/**
 * /gh: orgs and users before you type, repos ranked by name and
 * description while you type (archived repos lower), or the repos of
 * octo-org once you step into it.
 */
function github(query: string, inOrg: boolean): string {
  if (inOrg) {
    const repos = REPOS.filter((r) => r.name.startsWith("octo-org/") && !r.archived);
    return group("octo-org · most recently pushed", repos.length) + repos.map((r, i) => repoRow(r, i === 0, undefined, true)).join("");
  }
  const terms = splitTerms(query);
  if (terms.length === 0) {
    return (
      group("Orgs and users", 2) +
      row({ icon: glyph("▰"), title: "octo-org", sub: "48 repos", info: "Org ›", selected: true }) +
      row({ icon: glyph("▰"), title: "octocat", sub: "12 repos", info: "User ›" }) +
      group("Recents", 2) +
      repoRow(REPOS[3], false) +
      repoRow(REPOS[6], false)
    );
  }
  const ranked = REPOS.map((r) => ({ r, m: matchFields(terms, [{ text: r.name, weight: 1 }, { text: r.description, weight: 0.35 }]) }))
    .filter((x) => x.m)
    .map((x) => ({ ...x, score: (x.m?.score ?? 0) - (x.r.archived ? ARCHIVED_PENALTY : 0) }))
    .sort((a, b) => b.score - a.score);
  return group("Repos", ranked.length) + ranked.slice(0, 6).map((x, i) => repoRow(x.r, i === 0, x.m?.positions)).join("");
}

/**
 * The footer key hints for one kind of list.
 */
function footer(kind: keyof typeof FOOTERS): string {
  return FOOTERS[kind].map(([k, label]) => `<span><kbd>${esc(k)}</kbd>${esc(label)}</span>`).join("") + '<span class="kd-gear"><kbd>⌘B</kbd></span>';
}

const COMMANDS = [
  ["/tabs", "Open tabs"],
  ["/history", "History"],
  ["/gh", "GitHub repos"],
  ["/settings", "Settings"],
];

/**
 * Renders the list for the current query: a command and what it lists, the
 * command list while one is being typed, or the bookmark search.
 */
function listFor(state: DemoState): { list: string; chip: string; footer: string } {
  const q = state.query;
  if (q.startsWith("/tabs ")) return { list: tabs(), chip: "Tabs", footer: footer("tabs") };
  if (q.startsWith("/history ")) return { list: history(q.slice(9), state.stackOpen), chip: "History", footer: footer("history") };
  if (q.startsWith("/gh ")) return { list: github(q.slice(4), state.inOrg), chip: state.inOrg ? "octo-org ›" : "GitHub", footer: footer("github") };
  if (q.startsWith("/")) {
    const rows = COMMANDS.filter(([p]) => p.startsWith(q.trim()))
      .map(([p, label], i) => row({ icon: glyph("›"), title: `<span class="kd-cmd">${p}</span>&nbsp; ${label}`, selected: i === 0 }))
      .join("");
    return { list: group("Commands") + rows, chip: "Bookmarks", footer: footer("bookmarks") };
  }
  return { list: bookmarks(q), chip: "Bookmarks", footer: footer("bookmarks") };
}

/**
 * Shows the query, with a leading command in the accent colour.
 */
function queryHtml(q: string): string {
  const m = q.match(/^(\/\S+)(\s?)(.*)$/);
  return m ? `<span class="kd-cmd">${esc(m[1])}</span>${m[2] ? "&nbsp;" : ""}${esc(m[3])}` : esc(q);
}

/**
 * The first view, rendered on the server too, so the page never shows an
 * empty palette.
 */
export function initialView(): { list: string; chip: string; footer: string; caption: string } {
  return { list: home(), chip: "Bookmarks", footer: footer("bookmarks"), caption: captionHtml(SCENES[0]) };
}

/**
 * The caption under the palette: what the scene shows.
 */
function captionHtml(scene: Scene): string {
  return `<span>${esc(scene.text)}</span>`;
}

const SCENES: Scene[] = [
  { text: "Opens on any page, favorites first", run: async (p) => { p.set({ query: "", stackOpen: false, inOrg: false }); await p.wait(2400); } },
  { text: "A few letters of a title, address or folder", run: async (p) => { await p.type("pasta rec"); await p.wait(2000); } },
  { text: "Capitals are word starts", run: async (p) => { await p.erase(); await p.type("BFE"); await p.wait(1700); } },
  { text: "Actions on anything you find", run: async (p) => { await p.wait(250); p.show(actions(), "Actions", footer("actions")); await p.wait(2300); } },
  { text: "Every tab in every window", run: async (p) => { await p.erase(); await p.type("/tabs "); await p.wait(2300); } },
  { text: "Runs and pages fold into stacks", run: async (p) => { await p.erase(); await p.type("/history "); await p.wait(1500); await p.type("pipe"); await p.wait(1300); p.set({ stackOpen: true }); await p.wait(2300); p.set({ stackOpen: false }, false); } },
  { text: "Every repo in your GitHub orgs", run: async (p) => { await p.erase(); await p.type("/gh "); await p.wait(1300); await p.type("web"); await p.wait(2400); } },
  { text: "Step into an org and search only there", run: async (p) => { await p.erase("/gh "); p.set({ inOrg: true }); await p.wait(2600); p.set({ inOrg: false }, false); } },
];

const STOPPED = Symbol("stopped");

/**
 * Plays the scripted demo in the palette mock-up: types queries, shows what
 * the extension would list, and says what each scene shows in a caption. play() starts
 * or resumes from the first scene, stop() halts it at once.
 */
export class DemoPlayer {
  private run = 0;
  private state: DemoState = { query: "", stackOpen: false, inOrg: false };

  /**
   * Takes the elements of the mock-up the player writes into.
   */
  constructor(private el: DemoElements) {}

  /**
   * Starts the loop from the first scene; a running loop restarts.
   */
  play(): void {
    const run = ++this.run;
    void this.loop(run);
  }

  /**
   * Stops the loop and leaves the palette as it is.
   */
  stop(): void {
    this.run++;
    this.el.progress.innerHTML = "";
  }

  /**
   * Runs the scenes one after another until stopped.
   */
  private async loop(run: number): Promise<void> {
    try {
      for (;;) {
        for (let i = 0; i < SCENES.length; i++) {
          if (run !== this.run) return;
          await this.caption(captionHtml(SCENES[i]));
          this.el.progress.innerHTML = SCENES.map((_, k) => `<i class="${k < i ? "kd-done" : k === i ? "kd-now" : ""}"></i>`).join("");
          await SCENES[i].run(this);
        }
      }
    } catch (e) {
      if (e !== STOPPED) throw e;
    }
  }

  /**
   * Waits (stretched by PACE, so the whole demo can be slowed down in one
   * place), and throws to end the scene when the loop was stopped or
   * restarted meanwhile.
   */
  wait(ms: number): Promise<void> {
    const run = this.run;
    return new Promise((resolve, reject) => setTimeout(() => (run === this.run ? resolve() : reject(STOPPED)), ms * PACE));
  }

  /**
   * Fades the caption out, swaps its text and fades it back in. The first
   * scene of the first loop keeps the caption rendered on the server.
   */
  private async caption(html: string): Promise<void> {
    const el = this.el.caption;
    if (el.innerHTML === html) return;
    el.classList.add("kd-hidden");
    await this.wait(CAPTION_FADE_MS / PACE);
    el.innerHTML = html;
    el.classList.remove("kd-hidden");
  }

  /**
   * Changes the state and redraws the palette for it.
   */
  set(patch: Partial<DemoState>, redraw = true): void {
    this.state = { ...this.state, ...patch };
    if (!redraw) return;
    this.el.query.innerHTML = queryHtml(this.state.query);
    const view = listFor(this.state);
    this.show(view.list, view.chip, view.footer);
  }

  /**
   * Puts a list, chip and footer into the palette.
   */
  show(list: string, chip: string, foot: string): void {
    this.el.list.innerHTML = list;
    this.el.chip.textContent = chip;
    this.el.footer.innerHTML = foot;
  }

  /**
   * Types text after the current query, one key at a time.
   */
  async type(text: string): Promise<void> {
    for (const ch of text) {
      this.set({ query: this.state.query + ch });
      await this.wait((KEY_MS + Math.random() * KEY_JITTER_MS) / PACE);
    }
  }

  /**
   * Deletes the query back to the given start, one key at a time.
   */
  async erase(to = ""): Promise<void> {
    while (this.state.query.length > to.length) {
      this.set({ query: this.state.query.slice(0, -1) });
      await this.wait(28);
    }
  }
}
