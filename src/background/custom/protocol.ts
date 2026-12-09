export const PROTOCOL_VERSION = 1;
const MAX_TEXT = 300;
const MAX_ACTIONS = 20;

export type SourceActionType = "open" | "copy" | "call";

export interface SourceAction {
  id: string;
  label: string;
  description: string;
  type: SourceActionType;
  url?: string;
  text?: string;
  confirm?: string;
  danger: boolean;
}

export interface SourceDiscovery {
  name: string;
  placeholder: string;
  searchUrl: string;
  actions: SourceAction[];
}

export interface SourceItem {
  id: string;
  title: string;
  subtitle: string;
  detail: string;
  group?: string;
  url?: string;
  actions: SourceAction[];
}

export interface SourceSearch {
  items: SourceItem[];
  message?: string;
}

/**
 * Returns a value as trimmed text no longer than the palette can show, or
 * an empty string when it is not text.
 */
function text(value: unknown, max = MAX_TEXT): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/**
 * Resolves a URL from the source against the address it came from, so
 * "/konkord/search" works, and returns it only when it is http or https.
 */
export function resolveUrl(value: unknown, base: string): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  try {
    const url = new URL(value.trim(), base);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Tells whether a URL is on the same site (scheme, host and port) as the
 * source, the only place the source's token may be sent.
 */
export function sameOrigin(url: string, sourceUrl: string): boolean {
  return new URL(url).origin === new URL(sourceUrl).origin;
}

/**
 * Reads one action from the source, dropping it when it cannot work: an
 * open action needs a URL, a copy action text, and a call action a URL on
 * the source's own site (it is sent with the token).
 */
export function parseAction(raw: unknown, sourceUrl: string): SourceAction | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = text(r.id, 100);
  const label = text(r.label);
  const type = r.type === "open" || r.type === "copy" || r.type === "call" ? r.type : null;
  if (!id || !label || !type) return null;
  const action: SourceAction = { id, label, description: text(r.description), type, danger: r.danger === true };
  if (type === "copy") {
    const value = typeof r.text === "string" ? r.text.slice(0, 10000) : "";
    if (!value) return null;
    action.text = value;
    return action;
  }
  const url = resolveUrl(r.url, sourceUrl);
  if (!url) return null;
  if (type === "call" && !sameOrigin(url, sourceUrl)) return null;
  action.url = url;
  if (type === "call") {
    const confirm = text(r.confirm);
    if (confirm) action.confirm = confirm;
  }
  return action;
}

/**
 * Reads a list of actions, keeping the valid ones with unique ids.
 */
function parseActions(raw: unknown, sourceUrl: string): SourceAction[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: SourceAction[] = [];
  for (const entry of raw) {
    const action = parseAction(entry, sourceUrl);
    if (!action || seen.has(action.id)) continue;
    seen.add(action.id);
    out.push(action);
    if (out.length >= MAX_ACTIONS) break;
  }
  return out;
}

/**
 * Reads a source's discovery response: its name, search address and
 * general actions. Throws a message to show when it is not a Konkord
 * Commander source, or its search address is on another site.
 */
export function parseDiscovery(raw: unknown, sourceUrl: string): SourceDiscovery {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (typeof r.konkord !== "number") throw new Error("This address is not a Konkord Commander source (no \"konkord\" version).");
  if (r.konkord > PROTOCOL_VERSION) throw new Error("This source needs a newer version of Konkord Commander.");
  const searchUrl = resolveUrl(r.search, sourceUrl);
  if (!searchUrl) throw new Error("The source has no valid \"search\" address.");
  if (!sameOrigin(searchUrl, sourceUrl)) throw new Error("The source's search address must be on the same site as the source.");
  return {
    name: text(r.name, 80),
    placeholder: text(r.placeholder, 80),
    searchUrl,
    actions: parseActions(r.actions, sourceUrl),
  };
}

/**
 * Reads a search response: the results in the source's order, each with
 * its own actions, and an optional message for when there are none.
 * Results without an id or title, and repeated ids, are dropped.
 */
export function parseSearch(raw: unknown, sourceUrl: string, limit: number): SourceSearch {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const items: SourceItem[] = [];
  const seen = new Set<string>();
  for (const entry of Array.isArray(r.items) ? r.items : []) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    const id = text(e.id, 200);
    const title = text(e.title);
    if (!id || !title || seen.has(id)) continue;
    seen.add(id);
    const item: SourceItem = {
      id,
      title,
      subtitle: text(e.subtitle),
      detail: text(e.detail, 120),
      actions: parseActions(e.actions, sourceUrl),
    };
    const group = text(e.group, 80);
    if (group) item.group = group;
    const url = resolveUrl(e.url, sourceUrl);
    if (url) item.url = url;
    items.push(item);
    if (items.length >= limit) break;
  }
  const message = text(r.message);
  return message ? { items, message } : { items };
}
