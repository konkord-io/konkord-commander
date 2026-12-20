/*
 * An in-memory stand-in for the chrome.* APIs the extension's background and
 * palette use, so the real extension code runs on the website's front page
 * with sample bookmarks, tabs and history. Nothing leaves the page.
 */

type Listener = (...args: any[]) => any;

export interface FakeBookmark {
  id: string;
  parentId?: string;
  title: string;
  url?: string;
  index?: number;
  dateAdded?: number;
  children?: FakeBookmark[];
}

export interface FakeTab {
  id: number;
  windowId: number;
  index: number;
  title: string;
  url: string;
  active: boolean;
  pinned: boolean;
  highlighted: boolean;
  incognito: boolean;
  groupId: number;
  lastAccessed: number;
  favIconUrl?: string;
  status: "complete";
  discarded: boolean;
  autoDiscardable: boolean;
  audible: boolean;
  mutedInfo: { muted: boolean };
  selected: boolean;
}

export interface FakeGroup {
  id: number;
  windowId: number;
  title: string;
  color: string;
  collapsed: boolean;
}

export interface FakeHistoryItem {
  id: string;
  url: string;
  title: string;
  lastVisitTime: number;
  visitCount: number;
  typedCount: number;
}

export interface FakeData {
  tree: FakeBookmark;
  tabs: FakeTab[];
  groups: FakeGroup[];
  history: FakeHistoryItem[];
  sync: Record<string, unknown>;
  local: Record<string, unknown>;
  session: Record<string, unknown>;
  focusedWindow: number;
}

/**
 * Makes a chrome-style event object whose listeners can be called by the
 * fake itself.
 */
function event(): { addListener(l: Listener): void; removeListener(l: Listener): void; hasListener(l: Listener): boolean; listeners: Listener[] } {
  const listeners: Listener[] = [];
  return {
    listeners,
    addListener: (l) => void listeners.push(l),
    removeListener: (l) => {
      const i = listeners.indexOf(l);
      if (i >= 0) listeners.splice(i, 1);
    },
    hasListener: (l) => listeners.includes(l),
  };
}

/**
 * A chrome.storage area kept in a plain object, with get/set/remove as
 * Chrome answers them, reporting changes to onChanged.
 */
function storageArea(name: string, data: Record<string, unknown>, onChanged: ReturnType<typeof event>) {
  const clone = <T>(v: T): T => (v === undefined ? v : structuredClone(v));
  const notify = (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>): void => {
    if (Object.keys(changes).length) for (const l of [...onChanged.listeners]) l(changes, name);
  };
  return {
    async get(keys?: string | string[] | Record<string, unknown> | null): Promise<Record<string, unknown>> {
      if (keys == null) return clone({ ...data });
      if (typeof keys === "string") return keys in data ? { [keys]: clone(data[keys]) } : {};
      if (Array.isArray(keys)) return Object.fromEntries(keys.filter((k) => k in data).map((k) => [k, clone(data[k])]));
      return Object.fromEntries(Object.entries(keys).map(([k, d]) => [k, k in data ? clone(data[k]) : d]));
    },
    async set(items: Record<string, unknown>): Promise<void> {
      const changes: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
      for (const [k, v] of Object.entries(items)) {
        changes[k] = { oldValue: data[k], newValue: clone(v) };
        data[k] = clone(v);
      }
      notify(changes);
    },
    async remove(keys: string | string[]): Promise<void> {
      const changes: Record<string, { oldValue?: unknown }> = {};
      for (const k of Array.isArray(keys) ? keys : [keys]) {
        if (k in data) {
          changes[k] = { oldValue: data[k] };
          delete data[k];
        }
      }
      notify(changes);
    },
    async clear(): Promise<void> {
      await this.remove(Object.keys(data));
    },
    async setAccessLevel(): Promise<void> {},
    onChanged: event(),
  };
}

/**
 * Finds a bookmark node by id anywhere in the tree.
 */
function findNode(node: FakeBookmark, id: string): FakeBookmark | undefined {
  if (node.id === id) return node;
  for (const child of node.children ?? []) {
    const hit = findNode(child, id);
    if (hit) return hit;
  }
  return undefined;
}

/**
 * Wraps an object so any API the fake does not define still exists: an
 * unknown member is a function that resolves to undefined and also works
 * as an event with addListener.
 */
function lenient<T extends object>(target: T): T {
  return new Proxy(target, {
    get(obj, key) {
      if (key in obj) return (obj as Record<string | symbol, unknown>)[key];
      if (typeof key === "symbol" || key === "then") return undefined;
      const fallback = Object.assign(async () => undefined, event());
      (obj as Record<string, unknown>)[key] = fallback;
      return fallback;
    },
  });
}

/**
 * Builds the fake chrome object over the given sample data. sendMessage
 * hands a copy of the message to the background's onMessage listeners, as
 * if it came from tab demoTabId, and resolves with a copy of the answer.
 */
export function createFakeChrome(data: FakeData, demoTabId: number, version: string) {
  const onStorageChanged = event();
  const onMessage = event();
  const runtimeId = "konkord-demo";
  let nextTabId = 1000;

  const tabsIn = (windowId: number) => data.tabs.filter((t) => t.windowId === windowId).sort((a, b) => a.index - b.index);
  const matchesQuery = (t: FakeTab, q: Record<string, unknown>): boolean => {
    if (q.windowId != null && q.windowId !== -2 && t.windowId !== q.windowId) return false;
    if (q.windowId === -2 && t.windowId !== data.focusedWindow) return false;
    if (q.currentWindow && t.windowId !== data.focusedWindow) return false;
    if (q.lastFocusedWindow && t.windowId !== data.focusedWindow) return false;
    if (q.active != null && t.active !== q.active) return false;
    if (q.url != null && t.url !== q.url) return false;
    if (q.groupId != null && t.groupId !== q.groupId) return false;
    return true;
  };
  const windowOf = (id: number) => ({ id, focused: id === data.focusedWindow, type: "normal", state: "normal", incognito: false, alwaysOnTop: false, tabs: tabsIn(id) });

  const chrome = {
    runtime: lenient({
      id: runtimeId,
      lastError: undefined,
      getURL: (path: string) => `https://konkord-demo.invalid/${path.replace(/^\//, "")}`,
      getManifest: () => ({ version, name: "Konkord Commander", manifest_version: 3 }),
      onMessage,
      onInstalled: event(),
      onStartup: event(),
      async sendMessage(msg: unknown): Promise<unknown> {
        const sender = { id: runtimeId, tab: { id: demoTabId, windowId: data.focusedWindow } };
        const copy = structuredClone(msg);
        return new Promise((resolve) => {
          let answered = false;
          const respond = (value: unknown): void => {
            if (answered) return;
            answered = true;
            resolve(value === undefined ? undefined : structuredClone(value));
          };
          let async = false;
          for (const l of [...onMessage.listeners]) if (l(copy, sender, respond) === true) async = true;
          if (!async && !answered) respond(undefined);
        });
      },
    }),
    storage: lenient({
      sync: storageArea("sync", data.sync, onStorageChanged),
      local: storageArea("local", data.local, onStorageChanged),
      session: storageArea("session", data.session, onStorageChanged),
      onChanged: onStorageChanged,
    }),
    bookmarks: lenient({
      async getTree() {
        return [structuredClone(data.tree)];
      },
      async get(ids: string | string[]) {
        const list = Array.isArray(ids) ? ids : [ids];
        const found = list.map((id) => findNode(data.tree, id));
        if (found.some((n) => !n)) throw new Error("Can't find bookmark for id.");
        return found.map((n) => {
          const { children: _children, ...rest } = n as FakeBookmark;
          return structuredClone(rest);
        });
      },
      async getSubTree(id: string) {
        const node = findNode(data.tree, id);
        return node ? [structuredClone(node)] : [];
      },
      async getChildren(id: string) {
        return structuredClone(findNode(data.tree, id)?.children ?? []);
      },
      onCreated: event(),
      onRemoved: event(),
      onChanged: event(),
      onMoved: event(),
      onChildrenReordered: event(),
      onImportEnded: event(),
    }),
    tabs: lenient({
      TAB_ID_NONE: -1,
      async query(q: Record<string, unknown> = {}) {
        return structuredClone(data.tabs.filter((t) => matchesQuery(t, q)));
      },
      async get(id: number) {
        const tab = data.tabs.find((t) => t.id === id);
        if (!tab) throw new Error(`No tab with id: ${id}.`);
        return structuredClone(tab);
      },
      async create(props: { url?: string; windowId?: number }) {
        const windowId = props.windowId ?? data.focusedWindow;
        return { id: nextTabId++, windowId, index: tabsIn(windowId).length, url: props.url ?? "", title: props.url ?? "", active: true };
      },
      async update(id: number) {
        return structuredClone(data.tabs.find((t) => t.id === id));
      },
      async sendMessage() {
        return undefined;
      },
      onActivated: event(),
      onUpdated: event(),
      onRemoved: event(),
    }),
    tabGroups: lenient({
      TAB_GROUP_ID_NONE: -1,
      async query(q: { windowId?: number } = {}) {
        return structuredClone(data.groups.filter((g) => q.windowId == null || g.windowId === q.windowId));
      },
      async get(id: number) {
        const group = data.groups.find((g) => g.id === id);
        if (!group) throw new Error(`No group with id: ${id}.`);
        return structuredClone(group);
      },
    }),
    windows: lenient({
      WINDOW_ID_NONE: -1,
      WINDOW_ID_CURRENT: -2,
      async getLastFocused() {
        return structuredClone(windowOf(data.focusedWindow));
      },
      async getCurrent() {
        return structuredClone(windowOf(data.focusedWindow));
      },
      async get(id: number) {
        return structuredClone(windowOf(id));
      },
      async getAll() {
        return [...new Set(data.tabs.map((t) => t.windowId))].map((id) => structuredClone(windowOf(id)));
      },
      onRemoved: event(),
      onFocusChanged: event(),
      onCreated: event(),
    }),
    history: lenient({
      async search(q: { text?: string; startTime?: number; endTime?: number; maxResults?: number }) {
        const text = (q.text ?? "").toLowerCase();
        const hits = data.history
          .filter((h) => (q.startTime == null || h.lastVisitTime >= q.startTime) && (q.endTime == null || h.lastVisitTime <= q.endTime))
          .filter((h) => !text || `${h.title} ${h.url}`.toLowerCase().includes(text))
          .sort((a, b) => b.lastVisitTime - a.lastVisitTime);
        return structuredClone(hits.slice(0, q.maxResults ?? 100));
      },
      async getVisits({ url }: { url: string }) {
        const h = data.history.find((x) => x.url === url);
        return h ? [{ id: h.id, visitId: h.id, visitTime: h.lastVisitTime, referringVisitId: "0", transition: "link" }] : [];
      },
      onVisited: event(),
      onVisitRemoved: event(),
    }),
    permissions: lenient({
      async contains() {
        return true;
      },
      async request() {
        return true;
      },
    }),
    commands: lenient({
      async getAll() {
        return [
          { name: "toggle-palette", shortcut: "⇧⌘K", description: "Open Konkord Commander" },
          { name: "open-tabs", shortcut: "⇧⌘E", description: "Open /tabs" },
          { name: "open-history", shortcut: "⇧⌘Y", description: "Open /history" },
        ];
      },
      onCommand: event(),
    }),
    action: lenient({ onClicked: event() }),
    scripting: lenient({}),
    i18n: lenient({ getUILanguage: () => "en" }),
  };
  return lenient(chrome);
}
