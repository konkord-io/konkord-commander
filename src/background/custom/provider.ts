import { actionsKeyLabel } from "../live-settings";
import type { ActionIcon } from "../../shared/action-icons";
import { sourceHostPattern, type CommandConfig } from "../../shared/commands";
import { faviconUrl } from "../../shared/favicon";
import { sourceFavoriteKey, sourceItemOfFavoriteKey, loadFavorites, type Favorite } from "../../shared/favorites";
import { rankByFields, splitTerms } from "../../shared/fuzzy";
import { loadSourceRecents, recordSourceOpen } from "../../shared/source-recents";
import { loadCommandTokens } from "../../shared/tokens";
import type { ActionDef, OpenContext, Provider, ResultItem } from "../../shared/types";
import { openedFromIncognito } from "../incognito";
import { openUrl } from "../open";
import { markClose, resultItem, unknownAction } from "../providers/rows";
import { parseDiscovery, parseSearch, sameOrigin, type SourceAction, type SourceDiscovery, type SourceItem } from "./protocol";

import { ACTIONS_GROUP } from "../../shared/group-counts";
export const SOURCE_TOKEN_OWNER = "source";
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
 * Tells whether a response is a redirect that was not followed. With
 * redirect "manual" the browser hands back an opaque redirect (status 0)
 * instead of following it, so the token never leaves the source's address.
 */
export function isRedirect(response: Pick<Response, "type" | "status">): boolean {
  return response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400);
}

/**
 * Builds the error shown when a source redirects: sources are never
 * followed to another address, so the person must use the final address.
 */
export function redirectError(label: string): Error {
  return new Error(`${label} redirected to another address. Edit the command in ⚙ Settings → Commands and use the source's final address.`);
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
    response = await fetch(url, { ...init, headers, credentials: "omit", redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    const timedOut = err instanceof DOMException && err.name === "TimeoutError";
    throw new Error(timedOut ? `${label} did not answer within ${TIMEOUT_MS / 1000} seconds.` : `Could not reach ${label} at ${origin}.`);
  }
  if (isRedirect(response)) throw redirectError(label);
  if (!response.ok) throw await httpError(response, label);
  if (response.status === 204) return {};
  return response.json().catch(() => {
    throw new Error(`${label} did not answer with JSON.`);
  });
}

/**
 * Turns a source action into a ⌘K action: Open and Copy as they are, and
 * Call as a run action with a busy label, which asks first in the ⌘K menu
 * when the source gives a confirm question.
 */
export function toActionDef(action: SourceAction): ActionDef {
  const id = ACTION_ID + action.id;
  if (action.type === "open") return { id, label: action.label, kind: "open" };
  if (action.type === "copy") return { id, label: action.label, kind: "copy", text: action.text };
  if (action.confirm) {
    return { id, label: action.label, kind: "run", busyLabel: `${action.label}…`, danger: action.danger, ask: `${action.confirm.replace(/\?+$/, "")}?` };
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
 * Gives what ↵ opens for a result: its URL, or else the URL of its first
 * Open action, or undefined when it has neither.
 */
function openUrlOf(item: SourceItem): string | undefined {
  return item.url ?? item.actions.find((a) => a.type === "open" && a.url)?.url;
}

/**
 * Builds the row for one search result, with the icon of the page it
 * opens (or of the source when it opens nothing). Every result can be
 * starred as a favorite of this command, by the command's id and the
 * result's id, and saves its subtitle and what it opens with the
 * favorite, so it can still be shown and opened when the source no
 * longer lists it. Marked as having nothing to open when it has neither a
 * URL nor an Open action, so the footer shows no open keys.
 */
export function itemRow(providerId: string, item: SourceItem, sourceUrl: string, group: string | undefined): ResultItem {
  const opens = openUrlOf(item);
  return resultItem({
    id: ITEM_ROW + item.id,
    providerId,
    title: item.title,
    subtitle: item.subtitle,
    detail: item.detail || undefined,
    group,
    iconUrl: faviconUrl(item.url ?? sourceUrl),
    favoriteKey: sourceFavoriteKey(providerId, item.id),
    favoriteInfo: { subtitle: item.subtitle, ...(opens ? { url: opens } : {}) },
    ...(!opens ? { noOpen: true } : {}),
  });
}

/**
 * Turns a favorite or recent saved from a custom source back into a
 * result, from the title, subtitle and URL saved with it, for when the
 * source does not list it right now. It has no actions of its own; ↵ opens the saved URL.
 */
export function savedItem(itemId: string, favorite: Pick<Favorite, "title" | "subtitle" | "url">): SourceItem {
  return {
    id: itemId,
    title: favorite.title || itemId,
    subtitle: favorite.subtitle ?? "",
    detail: "",
    ...(favorite.url ? { url: favorite.url } : {}),
    actions: [],
  };
}

/**
 * Lists a custom source command's favorites as rows, in the order given:
 * each from the result as the source last answered it when it is known
 * (fresh title and actions), otherwise from what was saved with the
 * favorite. Favorites of other commands and other kinds are left out.
 */
export function favoriteRows(commandId: string, favorites: Favorite[], known: (id: string) => SourceItem | undefined, sourceUrl: string): ResultItem[] {
  const rows: ResultItem[] = [];
  for (const f of favorites) {
    const itemId = sourceItemOfFavoriteKey(f.key, commandId);
    if (itemId === undefined) continue;
    rows.push(itemRow(commandId, known(itemId) ?? savedItem(itemId, f), sourceUrl, undefined));
  }
  return rows;
}

/**
 * Finds the saved favorites of a command that match what was typed (by
 * title or subtitle) and that the source did not send in its answer, as
 * rows, best match first, so a starred result still turns up while typing
 * when the source no longer returns it.
 */
export function savedFavoriteMatches(commandId: string, favorites: Favorite[], query: string, sent: Set<string>, sourceUrl: string): ResultItem[] {
  const terms = splitTerms(query);
  if (terms.length === 0) return [];
  const saved = favorites.flatMap((f) => {
    const id = sourceItemOfFavoriteKey(f.key, commandId);
    return id === undefined || sent.has(id) ? [] : [savedItem(id, f)];
  });
  return rankByFields(saved, terms, (i) => [
    { text: i.title, weight: 3 },
    { text: i.subtitle, weight: 1 },
  ]).map((r) => markClose(itemRow(commandId, r.item, sourceUrl, undefined), r.close));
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
      ]).map((r) => markClose(actionRow(providerId, r.item, [r.positions[0] ?? [], r.positions[1] ?? []]), r.close))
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
   * Loads the results last shown from session storage into memory when any
   * of the given result ids is not known, such as after Chrome restarted
   * the background worker since they were shown.
   */
  async function recall(ids: string[]): Promise<void> {
    if (ids.every((id) => known.has(id))) return;
    const stored = ((await chrome.storage.session.get(sessionKey).catch(() => ({}))) as Record<string, unknown>)[sessionKey];
    if (Array.isArray(stored)) for (const item of stored as SourceItem[]) if (!known.has(item.id)) known.set(item.id, item);
  }

  /**
   * Finds a result by its id: one shown earlier, or else a favorite of
   * this command, from what was saved with it.
   */
  async function findItem(id: string): Promise<SourceItem | undefined> {
    await recall([id]);
    if (known.has(id)) return known.get(id);
    const favorite = (await loadFavorites()).find((f) => sourceItemOfFavoriteKey(f.key, cmd.id) === id);
    return favorite ? savedItem(id, favorite) : undefined;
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

  /**
   * Records a result as recently opened in this command, with the address
   * that was opened, unless the palette was opened from an incognito tab.
   */
  async function recordOpened(item: SourceItem, url: string, ctx: OpenContext): Promise<void> {
    if (await openedFromIncognito(ctx)) return;
    await recordSourceOpen(cmd.id, { id: item.id, title: item.title, subtitle: item.subtitle, url }).catch(() => {});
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
    listNoun: "result",
    resultsGroup: RESULTS_GROUP,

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
      const rows = arrangeSourceRows(cmd.id, discovery, result.items, query, sourceUrl);
      const saved = savedFavoriteMatches(cmd.id, await loadFavorites(), query, new Set(result.items.map((i) => i.id)), sourceUrl);
      return { items: [...rows, ...saved], message: saved.length ? undefined : result.message, ...more };
    },

    /**
     * Lists this command's starred results for the Favorites group and All
     * favorites, in your order (see favoriteRows), so a favorite shows even
     * when the source's answer right now does not include it.
     */
    async favorites(favs, limit) {
      const ids = favs.map((f) => sourceItemOfFavoriteKey(f.key, cmd.id)).filter((id): id is string => id !== undefined);
      await recall(ids);
      return favoriteRows(cmd.id, favs, (id) => known.get(id), sourceUrl).slice(0, limit);
    },

    /**
     * Lists the results opened from this command, newest first, for the
     * Recents group and All recents: each from the result as the source
     * last answered it when it is known, otherwise from what was saved
     * when it was opened.
     */
    async recents(limit) {
      const recent = await loadSourceRecents(cmd.id);
      await recall(recent.map((r) => r.id));
      return recent.slice(0, limit).map((r) => itemRow(cmd.id, known.get(r.id) ?? savedItem(r.id, r), sourceUrl, undefined));
    },

    /**
     * Opens a result's URL, or its first Open action when it has no URL of
     * its own (for a favorite the source no longer lists, the URL saved
     * with it); a result with neither points to its ⌘K actions.
     */
    async open(row, mode, ctx) {
      const item = row.id.startsWith(ITEM_ROW) ? await findItem(row.id.slice(ITEM_ROW.length)) : undefined;
      const url = item ? openUrlOf(item) : undefined;
      if (!item || !url) throw new Error(`This result has nothing to open. Press ${actionsKeyLabel()} for its actions.`);
      await openUrl(url, mode, ctx);
      await recordOpened(item, url, ctx);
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
        if (item) await recordOpened(item, action.url, ctx);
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
