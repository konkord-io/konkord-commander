import type { FakeBookmark, FakeData, FakeGroup, FakeHistoryItem, FakeTab } from "./fake-chrome";

export const DEMO_TAB_ID = 1;
export const OPS_URL = "https://ops.example.com/konkord";
const TOKEN = "demo-token";
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

type Entry = [string, string] | [string, Entry[]];

const BAR: Entry[] = [
  ["Inbox", "https://mail.example.com/inbox"],
  ["Team calendar", "https://calendar.example.com/team"],
  ["Wikipedia", "https://www.wikipedia.org/"],
  [
    "Work",
    [
      ["Pull requests", "https://github.com/pulls"],
      ["Billing dashboard", "https://dashboards.example.com/billing"],
      ["Design review notes", "https://docs.example.com/design-review"],
      ["Sprint board", "https://board.example.com/sprint"],
    ],
  ],
  [
    "Recipes",
    [
      ["Weeknight pasta", "https://cooking.example.com/weeknight-pasta"],
      ["Pasta recipes for busy days", "https://cooking.example.com/pasta-recipes"],
      ["Bread recipes", "https://bakery.example.com/recipes"],
      ["Sunday roast", "https://cooking.example.com/sunday-roast"],
    ],
  ],
];

const OTHER: Entry[] = [
  [
    "Kitchen",
    [
      ["Blender Fusion Elite", "https://shop.example.com/blender-fusion-elite"],
      ["Best French espresso beans", "https://coffee.example.com/espresso"],
    ],
  ],
  ["Reading", [["Wikipedia: Featured articles", "https://en.wikipedia.org/wiki/Wikipedia:Featured_articles"]]],
  ["Party", [["Buffet ideas", "https://party.example.com/buffet"]]],
  [
    "Travel",
    [
      ["Trip to Lisbon – packing list", "https://notes.example.com/lisbon-packing"],
      ["Flight check-in", "https://air.example.com/check-in"],
    ],
  ],
];

const FAVORITES = ["https://mail.example.com/inbox", "https://calendar.example.com/team", "https://cooking.example.com/weeknight-pasta", "https://github.com/pulls"];
const RECENT_BOOKMARKS = ["https://dashboards.example.com/billing", "https://notes.example.com/lisbon-packing", "https://www.wikipedia.org/"];

export const SITE_COLOURS: Record<string, string> = {
  "mail.example.com": "#2563eb",
  "calendar.example.com": "#0d9488",
  "www.wikipedia.org": "#52525b",
  "en.wikipedia.org": "#52525b",
  "github.com": "#24292f",
  "dashboards.example.com": "#dc2626",
  "docs.example.com": "#ca8a04",
  "board.example.com": "#16a34a",
  "cooking.example.com": "#b45309",
  "bakery.example.com": "#a16207",
  "shop.example.com": "#7c3aed",
  "coffee.example.com": "#78350f",
  "party.example.com": "#db2777",
  "notes.example.com": "#0891b2",
  "air.example.com": "#0284c7",
  "ci.example.com": "#bf3989",
  "news.example.com": "#ea580c",
  "status.example.com": "#16a34a",
  "logs.example.com": "#475569",
  "grafana.example.com": "#f97316",
};

/**
 * Builds the bookmark tree from the nested sample lists, numbering ids in
 * order, and returns it with a map from address to bookmark id.
 */
function buildTree(): { tree: FakeBookmark; ids: Record<string, string> } {
  let next = 10;
  const ids: Record<string, string> = {};
  const added = Date.now() - 90 * DAY;
  const fill = (parentId: string, entries: Entry[]): FakeBookmark[] =>
    entries.map(([title, rest], index) => {
      const id = String(next++);
      if (Array.isArray(rest)) return { id, parentId, title, index, dateAdded: added, children: fill(id, rest) };
      ids[rest] = id;
      return { id, parentId, title, url: rest, index, dateAdded: added };
    });
  const tree: FakeBookmark = {
    id: "0",
    title: "",
    children: [
      { id: "1", parentId: "0", title: "Bookmarks bar", index: 0, children: fill("1", BAR) },
      { id: "2", parentId: "0", title: "Other bookmarks", index: 1, children: fill("2", OTHER) },
    ],
  };
  return { tree, ids };
}

/**
 * Makes one open tab with Chrome's fields.
 */
function tab(id: number, windowId: number, index: number, title: string, url: string, ageMin: number, extra: Partial<FakeTab> = {}): FakeTab {
  return {
    id,
    windowId,
    index,
    title,
    url,
    active: false,
    pinned: false,
    highlighted: false,
    incognito: false,
    groupId: -1,
    lastAccessed: Date.now() - ageMin * MIN,
    status: "complete",
    discarded: false,
    autoDiscardable: true,
    audible: false,
    mutedInfo: { muted: false },
    selected: false,
    ...extra,
  };
}

/**
 * The open tabs: this page and four more in the focused window, two of them
 * in a "Lisbon" tab group, and three in a second window.
 */
function tabs(): { tabs: FakeTab[]; groups: FakeGroup[] } {
  const groups: FakeGroup[] = [{ id: 7, windowId: 1, title: "Lisbon", color: "cyan", collapsed: false }];
  return {
    groups,
    tabs: [
      tab(DEMO_TAB_ID, 1, 0, "Konkord Commander", "https://konkord.io/", 0, { active: true, highlighted: true, selected: true }),
      tab(2, 1, 1, "Design review notes", "https://docs.example.com/design-review", 14),
      tab(3, 1, 2, "Pull requests", "https://github.com/pulls", 22),
      tab(4, 1, 3, "Weeknight pasta", "https://cooking.example.com/weeknight-pasta", 41),
      tab(5, 1, 4, "Trip to Lisbon – packing list", "https://notes.example.com/lisbon-packing", 63, { groupId: 7 }),
      tab(6, 1, 5, "Flight check-in", "https://air.example.com/check-in", 64, { groupId: 7 }),
      tab(7, 2, 0, "Billing dashboard", "https://dashboards.example.com/billing", 2, { active: true }),
      tab(8, 2, 1, "Inbox", "https://mail.example.com/inbox", 5),
      tab(9, 2, 2, "Team calendar", "https://calendar.example.com/team", 90),
    ],
  };
}

/**
 * The browsing history: pipeline runs and docs pages that fold into stacks,
 * and everyday pages, with visit counts for the Habit order.
 */
function history(): FakeHistoryItem[] {
  const now = Date.now();
  const rows: [string, string, number, number][] = [
    ["https://github.com/pulls", "Pull requests", 8 * MIN, 40],
    ["https://ci.example.com/pipelines/api/runs/414", "api #414 passed · Pipelines", 19 * MIN, 1],
    ["https://ci.example.com/pipelines/api/runs/413", "api #413 running · Pipelines", 38 * MIN, 1],
    ["https://dashboards.example.com/billing", "Billing dashboard", 52 * MIN, 24],
    ["https://ci.example.com/pipelines/api/runs/412", "api #412 passed · Pipelines", 63 * MIN, 1],
    ["https://docs.example.com/payments/webhooks", "Webhooks · Payments docs", 80 * MIN, 3],
    ["https://ci.example.com/pipelines/web/runs/99", "web #99 passed · Pipelines", 2 * HOUR, 1],
    ["https://docs.example.com/payments/refunds", "Refunds · Payments docs", 2.5 * HOUR, 2],
    ["https://ci.example.com/pipelines/web/runs/98", "web #98 failed · Pipelines", 3 * HOUR, 1],
    ["https://docs.example.com/payments/testing", "Testing · Payments docs", 3.4 * HOUR, 2],
    ["https://news.example.com/", "Morning news", 4 * HOUR, 30],
    ["https://ci.example.com/settings/deploy", "Deploy pipeline settings", DAY + 3 * HOUR, 2],
    ["https://air.example.com/check-in", "Flight check-in", DAY + 5 * HOUR, 3],
    ["https://cooking.example.com/weeknight-pasta", "Weeknight pasta", DAY + 7 * HOUR, 9],
    ["https://mail.example.com/inbox", "Inbox", DAY + 9 * HOUR, 120],
  ];
  return rows.map(([url, title, age, visits], i) => ({ id: String(i + 1), url, title, lastVisitTime: now - age, visitCount: visits, typedCount: Math.floor(visits / 3) }));
}

/**
 * Everything the fake chrome starts with: bookmarks, favorites and recents,
 * tabs, history, settings with history stacks, a GitHub command for
 * octo-org and octocat, and an /ops command backed by a made-up service.
 */
export function sampleData(): FakeData {
  const { tree, ids } = buildTree();
  const { tabs: openTabs, groups } = tabs();
  const now = Date.now();
  const titleOf = (url: string): string => {
    const find = (n: FakeBookmark): string | undefined => (n.url === url ? n.title : n.children?.map(find).find(Boolean));
    return find(tree) ?? url;
  };
  const owner = { token: TOKEN, login: "octocat", method: "token" as const };
  return {
    tree,
    tabs: openTabs,
    groups,
    history: history(),
    focusedWindow: 1,
    sync: {
      settings: {
        theme: "dark",
        accent: "graphite",
        showUrl: true,
        showFolder: true,
        historyStacks: [
          { name: "Pipelines", pattern: "ci\\.example\\.com/pipelines/([^/]+)/", match: "regex" },
          { name: "Payments docs", pattern: "docs.example.com/payments/", match: "prefix" },
        ],
      },
      commands: [
        { id: "gh", prefix: "gh", label: "GitHub", type: "github", github: { owners: ["octo-org", "octocat"], includeArchived: true, refresh: "hour" } },
        { id: "ops", prefix: "ops", label: "Ops", type: "custom", custom: { url: OPS_URL } },
      ],
      ...Object.fromEntries(FAVORITES.map((url, i) => [`fav:url:${url}`, { title: titleOf(url), url, at: now + i, order: now + i }])),
    },
    local: {
      recentBookmarkOpens: RECENT_BOOKMARKS.map((url, i) => ({ id: ids[url], openedAt: now - (i + 1) * HOUR })),
      githubTokens: { gh: { "octo-org": owner, octocat: owner }, ops: { source: { token: TOKEN, login: "", method: "token" } } },
    },
    session: {
      recentTabs: [7, 8].map((tabId, i) => ({ tabId, at: now - (i + 1) * 2 * MIN })),
    },
  };
}

const REPOS: Record<string, { name: string; description: string; pushedHoursAgo: number; archived?: boolean }[]> = {
  "octo-org": [
    { name: "web", description: "The public website", pushedHoursAgo: 2 },
    { name: "api", description: "Public REST API", pushedHoursAgo: 1 },
    { name: "web-components", description: "Shared UI components", pushedHoursAgo: 26 },
    { name: "mobile", description: "iOS and Android app", pushedHoursAgo: 5 },
    { name: "infra", description: "Terraform and deploy scripts", pushedHoursAgo: 4 },
    { name: "web-legacy", description: "Old site, read-only", pushedHoursAgo: 17_000, archived: true },
    { name: "design-tokens", description: "Colours, type and spacing", pushedHoursAgo: 72 },
  ],
  octocat: [
    { name: "webhooks-demo", description: "Receive GitHub webhooks in 20 lines", pushedHoursAgo: 70 },
    { name: "dotfiles", description: "My shell and editor setup", pushedHoursAgo: 200 },
    { name: "hello-world", description: "My first repository", pushedHoursAgo: 9_000 },
  ],
};

const SERVICES = [
  { id: "api", team: "Platform", status: "healthy", version: "4.2.1" },
  { id: "billing", team: "Payments", status: "degraded", version: "2.9.0" },
  { id: "search", team: "Discovery", status: "healthy", version: "1.14.3" },
  { id: "notifier", team: "Platform", status: "down", version: "0.8.7" },
];

const RUNBOOKS = [
  { id: "rb-deploy", title: "Deploy a service", url: "https://docs.example.com/runbooks/deploy" },
  { id: "rb-oncall", title: "On-call handbook", url: "https://docs.example.com/runbooks/on-call" },
];

/**
 * Answers one JSON request with the given status.
 */
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/**
 * Answers the GitHub API calls the extension makes for the sample owners.
 */
function github(url: URL): Response {
  const path = url.pathname;
  if (path === "/user") return json({ login: "octocat", name: "The Octocat" });
  const user = /^\/users\/([^/]+)$/.exec(path);
  if (user) return json({ login: user[1], type: user[1] === "octo-org" ? "Organization" : "User" });
  const owner = /^\/orgs\/([^/]+)\/repos$/.exec(path)?.[1] ?? (path === "/user/repos" ? "octocat" : /^\/users\/([^/]+)\/repos$/.exec(path)?.[1]);
  if (owner && REPOS[owner]) {
    return json(
      REPOS[owner].map((r) => ({
        full_name: `${owner}/${r.name}`,
        description: r.description,
        private: false,
        archived: !!r.archived,
        fork: false,
        pushed_at: new Date(Date.now() - r.pushedHoursAgo * HOUR).toISOString(),
      })),
    );
  }
  return json({ message: "Not Found" }, 404);
}

/**
 * The made-up /ops service, answering the custom source protocol like the
 * example server in examples/custom-source: services with their status and
 * actions, runbooks, and general actions.
 */
async function ops(url: URL, init?: RequestInit): Promise<Response> {
  const auth = new Headers(init?.headers).get("authorization");
  if (auth !== `Bearer ${TOKEN}`) return json({ error: "Missing or wrong token" }, 401);
  const service = (s: (typeof SERVICES)[number]) => ({
    id: `service:${s.id}`,
    title: s.id,
    subtitle: `${s.team} · v${s.version}`,
    detail: s.status,
    group: "Services",
    url: `https://grafana.example.com/d/${s.id}`,
    actions: [
      { id: "logs", label: "Open logs", type: "open", url: `https://logs.example.com/?service=${s.id}` },
      { id: "copy-id", label: "Copy service id", type: "copy", text: s.id },
      { id: "restart", label: "Restart", type: "call", url: "/konkord/actions", confirm: `Restart ${s.id}?`, danger: true },
    ],
  });
  if (url.pathname === "/konkord") {
    return json({
      konkord: 1,
      name: "Ops",
      placeholder: "Search services and runbooks",
      search: "/konkord/search",
      actions: [
        { id: "status", label: "Open status page", description: "status.example.com", type: "open", url: "https://status.example.com/" },
        { id: "incident", label: "Declare incident", description: "Pages the on-call engineer", type: "call", url: "/konkord/actions", confirm: "Declare an incident and page on-call?", danger: true },
      ],
    });
  }
  if (url.pathname === "/konkord/search") {
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);
    const hit = (text: string): boolean => words.every((w) => text.toLowerCase().includes(w));
    const items = q
      ? [
          ...SERVICES.filter((s) => hit(`${s.id} ${s.team} ${s.status}`)).map(service),
          ...RUNBOOKS.filter((r) => hit(r.title)).map((r) => ({ id: `runbook:${r.id}`, title: r.title, subtitle: r.url.replace("https://", ""), group: "Runbooks", url: r.url, actions: [] })),
        ]
      : SERVICES.filter((s) => s.status !== "healthy").map((s) => ({ ...service(s), group: "Needs attention" }));
    return json({ items, message: q ? `Nothing in Ops matches “${q}”.` : "All services are healthy." });
  }
  if (url.pathname === "/konkord/actions") return json({ message: "Done." });
  return json({ error: "Not found" }, 404);
}

/**
 * Wraps fetch so the extension's calls to GitHub and to the /ops service are
 * answered from the sample data; every other request goes out as usual.
 */
export function installFetch(): void {
  const real = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (url.origin === "https://api.github.com") return github(url);
    if (url.origin === new URL(OPS_URL).origin) return ops(url, init);
    return real(input, init);
  };
}
