import { actionsKeyLabel } from "../live-settings";
import type { ActionIcon } from "../../shared/action-icons";
import { sourceHostPattern, type CommandConfig } from "../../shared/commands";
import { faviconUrl } from "../../shared/favicon";
import { canBeFavorite, urlFavoriteKey } from "../../shared/favorites";
import { rankByFields, splitTerms } from "../../shared/fuzzy";
import { loadCommandTokens } from "../../shared/tokens";
import type { ActionDef, Provider, ResultItem } from "../../shared/types";
import { openUrl } from "../open";
import { resultItem, unknownAction } from "../providers/rows";
import { parseDiscovery, parseSearch, sameOrigin, type SourceAction, type SourceDiscovery, type SourceItem } from "./protocol";

export const SOURCE_TOKEN_OWNER = "source";
const ACTIONS_GROUP = "Actions";
const RESULTS_GROUP = "Results";
const ACTION_ROW = "action:";
const ITEM_ROW = "item:";
const ACTION_ID = "src:";
const DISCOVERY_MAX_AGE_MS = 5 * 60 * 1000;
const TIMEOUT_MS = 10_000;
const ACTION_ICONS_BY_TYPE: Record<SourceAction["type"], ActionIcon> = { open: "open", copy: "copy", call: "run" };
const ENTER_LABELS_BY_TYPE: Record<SourceAction["type"], string> = { open: "Open", copy: "Copy", call: "Run" };

const discoveries = new Map<string, { at: number; url: string; token: string; discovery: SourceDiscovery }>();

/**
 * Reads the token saved for a custom source command on this computer, or
 * an empty string when it has none.
 */
async function tokenFor(commandId: string): Promise<string> {
  return (await loadCommandTokens(commandId))[SOURCE_TOKEN_OWNER]?.token ?? "";
}

/**
 * Builds the error shown when a source answers with an HTTP error, using
 * the source's own "error" text when it sends one.
 */
async function httpError(response: Response, label: string): Promise<Error> {
  const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
  if (body && typeof body.error === "string" && body.error.trim()) return new Error(`${label}: ${body.error.trim().slice(0, 300)}`);
  if (response.status === 401 || response.status === 403) return new Error(`${label} refused the token (HTTP ${response.status}). Check it in ⚙ Settings → Commands.`);
  return new Error(`${label} answered HTTP ${response.status}.`);
}

/**
 * Sends one request to a source with its token as a Bearer header and
 * returns the JSON it answers, turning network, permission and HTTP
 * problems into messages the palette can show.
 */
export async function sourceFetch(url: string, token: string, label: string, init: RequestInit = {}): Promise<unknown> {
  const origin = new URL(url).origin;
  if (!(await chrome.permissions.contains({ origins: [sourceHostPattern(url)] }))) {
    throw new Error(`${label} needs access to ${origin}. Open ⚙ Settings → Commands, edit the command and save it to allow it.`);
  }
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  let response: Response;
  try {
    response = await fetch(url, { ...init, headers, credentials: "omit", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    const timedOut = err instanceof DOMException && err.name === "TimeoutError";
    throw new Error(timedOut ? `${label} did not answer within ${TIMEOUT_MS / 1000} seconds.` : `Could not reach ${label} at ${origin}.`);
  }
  if (!response.ok) throw await httpError(response, label);
  if (response.status === 204) return {};
  return response.json().catch(() => {
    throw new Error(`${label} did not answer with JSON.`);
  });
}

/**
 * Turns a source action into a ⌘K action: Open and Copy as they are, and
 * Call as a confirmation when the source asks for one, otherwise as a run
 * action with a busy label.
 */
export function toActionDef(action: SourceAction): ActionDef {
  const id = ACTION_ID + action.id;
  if (action.type === "open") return { id, label: action.label, kind: "open" };
  if (action.type === "copy") return { id, label: action.label, kind: "copy", text: action.text };
  if (action.confirm) {
    return { id, label: action.label, kind: "confirm", confirmLabel: action.confirm.replace(/\?+$/, ""), danger: action.danger };
  }
  return { id, label: action.label, kind: "run", busyLabel: `${action.label}…`, danger: action.danger };
}

/**
 * Builds the row for one of the source's general actions, shown in the
 * Actions group; ↵ runs it, and the footer says what that does: open,
 * copy or run.
 */
function actionRow(providerId: string, action: SourceAction, positions?: number[][]): ResultItem {
  return resultItem(
    {
      id: ACTION_ROW + action.id,
      providerId,
      title: action.label,
      subtitle: action.description,
      group: ACTIONS_GROUP,
      actionId: ACTION_ID + action.id,
      lineIcon: action.danger ? "trash" : ACTION_ICONS_BY_TYPE[action.type],
      enterLabel: ENTER_LABELS_BY_TYPE[action.type],
    },
    positions,
  );
}

/**
 * Builds the row for one search result, with the icon of the page it
 * opens (or of the source when it opens nothing), starrable as a favorite
 * when it has a URL, marked as having nothing to open when it has neither
 * a URL nor an Open action (so the footer shows no open keys), and as
 * having no ⌘K actions when the source gave it none and it cannot be a
 * favorite.
 */
function itemRow(providerId: string, item: SourceItem, sourceUrl: string, group: string | undefined): ResultItem {
  return resultItem({
    id: ITEM_ROW + item.id,
    providerId,
    title: item.title,
    subtitle: item.subtitle,
    detail: item.detail || undefined,
    group,
    iconUrl: faviconUrl(item.url ?? sourceUrl),
    favoriteKey: item.url && canBeFavorite(item.url) ? urlFavoriteKey(item.url) : undefined,
    ...(item.actions.length === 0 && !(item.url && canBeFavorite(item.url)) ? { noActions: true } : {}),
    ...(!item.url && !item.actions.some((a) => a.type === "open" && a.url) ? { noOpen: true } : {}),
  });
}

/**
 * Lays out a search: the general actions (all of them before typing, the
 * matching ones while typing) under Actions, then the source's results in
 * its order and groups. Ungrouped results get a Results header when there
 * are actions above them, so they do not look like actions.
 */
export function arrangeSourceRows(
  providerId: string,
  discovery: SourceDiscovery,
  items: SourceItem[],
  query: string,
  sourceUrl: string,
): ResultItem[] {
  const terms = splitTerms(query);
  const actions = terms.length
    ? rankByFields(discovery.actions, terms, (a) => [
        { text: a.label, weight: 3 },
        { text: a.description, weight: 1 },
      ]).map((r) => actionRow(providerId, r.item, [r.positions[0] ?? [], r.positions[1] ?? []]))
    : discovery.actions.map((a) => actionRow(providerId, a));
  const fallbackGroup = actions.length ? RESULTS_GROUP : undefined;
  return [...actions, ...items.map((i) => itemRow(providerId, i, sourceUrl, i.group ?? fallbackGroup))];
}

/**
 * Creates the provider for a custom source command: it asks the source
 * (with its token) what it can do and where to search, sends what is typed
 * to that search address, and shows the results and their actions.
 */
export function createCustomSourceProvider(cmd: CommandConfig): Provider {
  const sourceUrl = cmd.custom?.url ?? "";
  const label = cmd.label || cmd.prefix;
  const sessionKey = `customItems:${cmd.id}`;
  const known = new Map<string, SourceItem>();

  /**
   * Fetches the source's discovery response, reusing it for five minutes
   * as long as the address and token stay the same.
   */
  async function discover(): Promise<SourceDiscovery> {
    const token = await tokenFor(cmd.id);
    const cached = discoveries.get(cmd.id);
    if (cached && cached.url === sourceUrl && cached.token === token && Date.now() - cached.at < DISCOVERY_MAX_AGE_MS) {
      return cached.discovery;
    }
    const discovery = parseDiscovery(await sourceFetch(sourceUrl, token, label), sourceUrl);
    discoveries.set(cmd.id, { at: Date.now(), url: sourceUrl, token, discovery });
    return discovery;
  }

  /**
   * Remembers the results just shown, in memory and in session storage, so
   * their actions can be found again when ⌘K is pressed, even after Chrome
   * restarted the background worker in between.
   */
  async function remember(items: SourceItem[]): Promise<void> {
    for (const item of items) known.set(item.id, item);
    await chrome.storage.session.set({ [sessionKey]: items }).catch(() => {});
  }

  /**
   * Finds a result shown earlier by its id.
   */
  async function findItem(id: string): Promise<SourceItem | undefined> {
    if (!known.has(id)) {
      const stored = ((await chrome.storage.session.get(sessionKey).catch(() => ({}))) as Record<string, unknown>)[sessionKey];
      if (Array.isArray(stored)) for (const item of stored as SourceItem[]) known.set(item.id, item);
    }
    return known.get(id);
  }

  /**
   * Finds the source action a palette row and action id stand for: one of
   * the general actions, or one of a result's own actions.
   */
  async function findAction(row: ResultItem, actionId: string): Promise<{ action: SourceAction; item?: SourceItem }> {
    const id = actionId.startsWith(ACTION_ID) ? actionId.slice(ACTION_ID.length) : "";
    if (row.id.startsWith(ACTION_ROW)) {
      const action = (await discover()).actions.find((a) => a.id === id);
      if (action) return { action };
    } else if (row.id.startsWith(ITEM_ROW)) {
      const item = await findItem(row.id.slice(ITEM_ROW.length));
      const action = item?.actions.find((a) => a.id === id);
      if (action) return { action, item };
    }
    throw unknownAction(actionId);
  }

  return {
    id: cmd.id,
    label,
    prefix: cmd.prefix,
    get placeholder() {
      const cached = discoveries.get(cmd.id)?.discovery;
      return cached?.placeholder || `Search ${cached?.name || label}`;
    },
    emptyText: "Nothing here yet. Type to search.",

    /**
     * Sends what is typed (also when nothing is) to the source's search
     * address and shows its answer below the matching general actions. A
     * full page (as many results as the limit asked for) sets more, so the
     * palette asks again with a higher limit as you scroll; a source that
     * has no more then answers with fewer, which ends the list.
     */
    async search(query, limit) {
      const discovery = await discover();
      const url = new URL(discovery.searchUrl);
      url.searchParams.set("q", query.trim());
      url.searchParams.set("limit", String(limit));
      const result = parseSearch(await sourceFetch(url.href, await tokenFor(cmd.id), label), sourceUrl, limit);
      await remember(result.items);
      const more = result.items.length >= limit ? { more: true } : {};
      return { items: arrangeSourceRows(cmd.id, discovery, result.items, query, sourceUrl), message: result.message, ...more };
    },

    /**
     * Opens a result's URL, or its first Open action when it has no URL of
     * its own; a result with neither points to its ⌘K actions.
     */
    async open(row, mode, ctx) {
      const item = row.id.startsWith(ITEM_ROW) ? await findItem(row.id.slice(ITEM_ROW.length)) : undefined;
      const url = item?.url ?? item?.actions.find((a) => a.type === "open")?.url;
      if (!url) throw new Error(`This result has nothing to open. Press ${actionsKeyLabel()} for its actions.`);
      await openUrl(url, mode, ctx);
    },

    /**
     * Lists the ⌘K actions of a result as the source described them, or
     * the one action a general action row stands for.
     */
    async actions(row) {
      if (row.id.startsWith(ACTION_ROW)) {
        const action = (await discover()).actions.find((a) => ACTION_ID + a.id === row.actionId);
        return action ? [toActionDef(action)] : [];
      }
      const item = await findItem(row.id.slice(ITEM_ROW.length));
      return (item?.actions ?? []).map(toActionDef);
    },

    /**
     * Runs a source action: Open opens its URL; Call sends a POST to the
     * source with the token, naming the action and the result, and returns
     * the message the source answers with, if any.
     */
    async runAction(row, actionId, _value, mode, ctx) {
      const { action, item } = await findAction(row, actionId);
      if (action.type === "open" && action.url) {
        await openUrl(action.url, mode ?? "newTab", ctx);
        return;
      }
      if (action.type !== "call" || !action.url || !sameOrigin(action.url, sourceUrl)) throw unknownAction(actionId);
      const answer = await sourceFetch(action.url, await tokenFor(cmd.id), label, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: action.id, item: item?.id ?? null }),
      });
      const message = (answer as { message?: unknown } | null)?.message;
      const said = typeof message === "string" ? message.trim().slice(0, 300) : "";
      return said || `${action.label}: done`;
    },
  };
}
