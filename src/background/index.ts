import type { ActionsResponse, CommandsResponse, NoticeResponse, OpenContext, RequestMessage, RunActionResponse, SearchResponse } from "../shared/types";
import { CLOSE_OVERLAY, FRAME_READY, isTabPageAddress, QUERY_KEY, SET_FRAME_QUERY, tabPageUrl } from "../shared/messaging";
import { readKey } from "../shared/storage";
import { loadSettings, PALETTE_WIDTH_PX } from "../shared/settings";
import { fallbackWindowBounds } from "./window-bounds";
import { isNewTabPage } from "./new-tab";
import { commandText } from "../shared/query";
import { commandSymbol } from "./live-settings";
import { clearRepoCache } from "./github/repos";
import { CHROME_COMMANDS } from "../shared/chrome-commands";
import { startDevReload } from "./dev-reload";
import { actionsWithFavorite, bulkActionsFor, FAVORITE_ACTION_ID, markNoActions, moveFavorite, MOVE_FAVORITE_ACTION_ID, pickFields, runBulkActionFor, searchWithFavorites, toggleFavorite } from "./favorites";
import { watchRecentTabs } from "./recent-tabs";
import { watchBookmarks } from "./providers/bookmarks";
import { warmHistory, watchHistory } from "./providers/history";
import { getProvider, listCommands, queryForCommand, resolveQuery } from "./providers/index";
import { openOptionsPage } from "./options-page";
import { arrangeCloseMatches } from "./providers/rows";
import { spaceHint } from "./space-hint";
import { currentNotice, dismissNotice, watchNotices } from "./notices";

const RESULT_LIMIT = 50;
const MAX_RESULT_LIMIT = 20000;
const FALLBACK_KEY = "fallbackWindowId";
const OVERLAY_TABS_KEY = "overlayTabIds";

/**
 * Closes the fallback palette window if one is open, returning whether it
 * did, so the shortcut toggles that window like it toggles the overlay.
 */
async function closeFallbackWindow(): Promise<boolean> {
  const id = await readKey<number>("session", FALLBACK_KEY);
  if (id == null) return false;
  await chrome.storage.session.remove(FALLBACK_KEY);
  try {
    await chrome.windows.remove(id);
    return true;
  } catch {
    return false;
  }
}

/**
 * Opens the palette in a popup window as wide as the Width setting, placed
 * over the current browser window like the overlay (see fallbackWindowBounds). Used on pages where Chrome forbids script injection, such
 * as chrome:// pages, the New Tab page and the Web Store.
 */
async function openFallbackWindow(tab: chrome.tabs.Tab | undefined, query?: string): Promise<void> {
  if (await closeFallbackWindow()) return;
  const width = PALETTE_WIDTH_PX[(await loadSettings()).width];
  const parent = await chrome.windows.getLastFocused().catch(() => null);
  const { left, top, height } = fallbackWindowBounds(parent, width);
  const url = new URL(chrome.runtime.getURL("palette.html"));
  if (tab?.id != null) url.searchParams.set("tabId", String(tab.id));
  if (query) url.searchParams.set("q", query);
  const win = await chrome.windows.create({
    url: url.toString(),
    type: "popup",
    width,
    height,
    left,
    top,
    focused: true,
  });
  if (win?.id != null) await chrome.storage.session.set({ [FALLBACK_KEY]: win.id });
}

/**
 * Gives the address of palette.html under the extension's fixed id. A tab
 * shows the page there even when it was opened through the dynamic address
 * chrome.runtime.getURL returns (palette.html is web-accessible with
 * use_dynamic_url), so this is the one to recognise the takeover page by.
 */
function tabPageBase(): string {
  return `chrome-extension://${chrome.runtime.id}/palette.html`;
}

/**
 * Sends a tab showing Commander's New Tab takeover page back to the New Tab
 * page, unless the tab is already on its way to a result opened there. It
 * loads the New Tab page afresh rather than going back, since Chrome skips
 * the New Tab page's history entry once an extension has navigated away
 * from it.
 */
async function leaveTabPage(tabId: number | undefined): Promise<void> {
  if (tabId == null) return;
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  const base = tabPageBase();
  if (!tab || !isTabPageAddress(tab.url, base)) return;
  if (tab.pendingUrl && !isTabPageAddress(tab.pendingUrl, base)) return;
  await chrome.tabs.update(tabId, { url: "chrome://newtab/" }).catch(() => {});
}

/**
 * Replaces an empty New Tab tab with Commander's takeover page: opens the
 * page in a new tab at the same place (same window, position and tab
 * group) and closes the New Tab one. Loading the page into the New Tab tab
 * itself would leave the keyboard in the address bar, where Chrome puts it
 * on a New Tab, so typing would not reach the palette; a tab Chrome opens
 * with the page gives the page the keyboard.
 */
async function takeOverTab(target: chrome.tabs.Tab, url: string): Promise<void> {
  const created = await chrome.tabs.create({ url, windowId: target.windowId, index: target.index, active: true, pinned: target.pinned });
  if (created.id != null && target.groupId != null && target.groupId >= 0) {
    await chrome.tabs.group({ tabIds: created.id, groupId: target.groupId }).catch(() => {});
  }
  if (target.id != null) await chrome.tabs.remove(target.id).catch(() => {});
}

/**
 * Shows or hides the palette for a tab: injects the overlay content script,
 * which toggles itself if already present, and falls back to the popup
 * window when injection is not allowed. On the New Tab page, where the
 * overlay is not allowed either but the tab is empty, Commander's own page
 * with the overlay look takes the tab's place instead (see takeOverTab) (not in incognito,
 * where the extension's pages cannot load); on that page the shortcut
 * closes it again, or shows the query it hands over. A query, such as "/tabs " from the
 * open-tabs shortcut, is handed to the overlay first so it opens with that
 * command filled in. Starts loading recent history at the same time, so
 * /history is quick once asked for.
 */
async function togglePalette(tab: chrome.tabs.Tab | undefined, query?: string): Promise<void> {
  warmHistory();
  const target = tab ?? (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
  if (target?.id == null) {
    await openFallbackWindow(undefined, query);
    return;
  }
  const base = tabPageBase();
  if (isTabPageAddress(target.url, base)) {
    if (query) await chrome.tabs.update(target.id, { url: tabPageUrl(base, query) });
    else await leaveTabPage(target.id);
    return;
  }
  if (!target.incognito && isNewTabPage(target.url ?? target.pendingUrl)) {
    await takeOverTab(target, tabPageUrl(base, query));
    return;
  }
  try {
    await chrome.scripting.executeScript({
      target: { tabId: target.id },
      func: (key: string, q: string | null) => {
        (globalThis as Record<string, unknown>)[key] = q;
      },
      args: [QUERY_KEY, query ?? null],
    });
    await chrome.scripting.executeScript({ target: { tabId: target.id }, files: ["content.js"] });
    await rememberOverlayTab(target.id);
  } catch {
    await openFallbackWindow(target, query);
  }
}

/**
 * Notes a tab the palette was injected into, so switching away from it can
 * close the palette there.
 */
async function rememberOverlayTab(tabId: number): Promise<void> {
  const stored = await readKey<number[]>("session", OVERLAY_TABS_KEY);
  const tabs = new Set(stored ?? []);
  tabs.add(tabId);
  await chrome.storage.session.set({ [OVERLAY_TABS_KEY]: [...tabs] });
}

/**
 * Closes the palette in every other tab it was opened in when a tab is
 * activated, so it never waits in a tab you come back to. Tabs where it is
 * already gone ignore the message.
 */
async function closeOverlaysExcept(activeTabId: number): Promise<void> {
  const stored = await readKey<number[]>("session", OVERLAY_TABS_KEY);
  const others = (stored ?? []).filter((id) => id !== activeTabId);
  if (others.length === 0) return;
  await chrome.storage.session.set({ [OVERLAY_TABS_KEY]: (stored ?? []).filter((id) => id === activeTabId) });
  await Promise.all(others.map((id) => chrome.tabs.sendMessage(id, { type: CLOSE_OVERLAY }).catch(() => {})));
}

/**
 * Passes a message between the palette frame and the content script that
 * hosts it, both of which live in the sender's tab: the frame's "ready" and
 * "close" go to the content script in the tab's top frame, and a query a
 * shortcut hands over goes to the frame. Nothing typed into the palette is
 * ever part of these messages, and the page itself cannot see them.
 */
async function relayToTab(
  sender: chrome.runtime.MessageSender,
  msg: Extract<RequestMessage, { type: "frameReady" | "closeFrame" | "frameQuery" }>,
): Promise<void> {
  const tabId = sender.tab?.id;
  if (tabId == null) return;
  const send = msg.type === "frameQuery"
    ? chrome.tabs.sendMessage(tabId, { type: SET_FRAME_QUERY, query: msg.query })
    : chrome.tabs.sendMessage(tabId, { type: msg.type === "frameReady" ? FRAME_READY : CLOSE_OVERLAY }, { frameId: 0 });
  await send.catch(() => {});
}

/**
 * Makes chrome.storage.local, which holds the GitHub tokens, readable only
 * by the extension's own pages and service worker. Chrome's default also
 * lets content scripts read it, and those run inside web pages; the
 * overlay never needs it, since it asks the background for everything.
 * Fails closed: the returned promise rejects when the lock could not be
 * set, and every request waits for it, so none is answered unlocked.
 */
async function lockLocalStorage(): Promise<void> {
  try {
    await chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
  } catch (err) {
    console.warn("[konkord] could not restrict local storage", err);
    throw new Error("Konkord Commander could not lock its stored data, so it refuses requests. Reload the extension.");
  }
}

/**
 * Handles one message from the overlay frame, the content script that hosts
 * it, or the fallback window: passes messages between the frame and its
 * content script, opens the fallback window when the frame cannot load,
 * sends the New Tab takeover page back when it closes, runs a search
 * through the provider the query routes to (inside the bookmark folder the
 * palette entered, if any), opens a chosen result, lists or
 * runs a result's ⌘K actions (with favorites first, and marking favorites
 * and moving one in your order handled here for every provider, also for
 * several picked results at once), lists the configured "/" commands, hands
 * out or dismisses the welcome or update notice, or opens the options page
 * (content scripts cannot do that themselves).
 */
async function handleMessage(
  msg: RequestMessage,
  sender: chrome.runtime.MessageSender,
): Promise<SearchResponse | ActionsResponse | CommandsResponse | RunActionResponse | NoticeResponse> {
  const ctx: OpenContext = ("ctx" in msg && msg.ctx) || { tabId: sender.tab?.id };
  if (msg.type === "openOptions") {
    await openOptionsPage(msg.tab);
    return { ok: true };
  }
  if (msg.type === "clearRepoCache") {
    await clearRepoCache(msg.commandId);
    return { ok: true };
  }
  if (msg.type === "commands") {
    return { commands: await listCommands() };
  }
  if (msg.type === "notice") {
    return { notice: await currentNotice() };
  }
  if (msg.type === "dismissNotice") {
    await dismissNotice(msg.id);
    return { ok: true };
  }
  if (msg.type === "frameReady" || msg.type === "closeFrame" || msg.type === "frameQuery") {
    await relayToTab(sender, msg);
    return { ok: true };
  }
  if (msg.type === "leaveTabPage") {
    await leaveTabPage(sender.tab?.id);
    return { ok: true };
  }
  if (msg.type === "openFallback") {
    await openFallbackWindow(sender.tab, msg.query);
    return { ok: true };
  }
  if (msg.type === "actions") {
    const provider = await getProvider(msg.item.providerId);
    if (msg.item.bulk) return { actions: await bulkActionsFor(provider, msg.item.bulk, ctx) };
    return { actions: await actionsWithFavorite(provider, msg.item, ctx) };
  }
  if (msg.type === "runAction" && msg.item.bulk) {
    const provider = await getProvider(msg.item.providerId);
    return { ok: true, message: await runBulkActionFor(provider, msg.item.bulk, msg.actionId, msg.value, ctx) };
  }
  if (msg.type === "runAction" && msg.actionId === FAVORITE_ACTION_ID) {
    return { ok: true, message: await toggleFavorite(msg.item) };
  }
  if (msg.type === "runAction" && msg.actionId === MOVE_FAVORITE_ACTION_ID) {
    await moveFavorite(msg.item, msg.value);
    return { ok: true };
  }
  if (msg.type === "runAction") {
    const provider = await getProvider(msg.item.providerId);
    if (!provider?.runAction) throw new Error("This result has no actions");
    const message = await provider.runAction(msg.item, msg.actionId, msg.value, msg.mode, ctx);
    return message ? { ok: true, message } : { ok: true };
  }
  if (msg.type === "search") {
    const { provider, rest, unknownPrefix } = await resolveQuery(msg.query);
    if (unknownPrefix) {
      return {
        seq: msg.seq,
        providerId: provider.id,
        providerLabel: "Unknown command",
        placeholder: provider.placeholder,
        message: `Unknown command ${commandText(commandSymbol(), unknownPrefix)}. Type ${commandSymbol()} to see the commands.`,
        items: [],
      };
    }
    const limit = Math.min(Math.max(Math.floor(msg.limit ?? RESULT_LIMIT), 1), MAX_RESULT_LIMIT);
    const found = await searchWithFavorites(provider, rest, limit, ctx, msg.folderId);
    const { more, folder, placeholder, reorderable } = found;
    const items = arrangeCloseMatches(found.items);
    const hint = items.length === 0 ? await spaceHint(rest, (q) => searchWithFavorites(provider, q, 1, ctx, msg.folderId)) : undefined;
    const message = hint ? `Nothing matches. Try a space: ${hint}` : found.message;
    return {
      seq: msg.seq,
      providerId: provider.id,
      providerLabel: provider.label,
      placeholder: placeholder ?? provider.placeholder,
      emptyText: provider.emptyText,
      enterLabel: provider.enterLabel,
      card: provider.card,
      ...(provider.runBulkAction ? pickFields(provider) : {}),
      ...(more ? { more: true } : {}),
      ...(folder?.length ? { folder } : {}),
      ...(provider.topLabel ? { topLabel: provider.topLabel } : {}),
      ...(reorderable ? { reorderable: true } : {}),
      items: markNoActions(provider, items),
      ...(message ? { message } : {}),
    };
  }
  const provider = await getProvider(msg.item.providerId);
  if (provider?.openMany && msg.item.bulk?.length) {
    await provider.openMany(msg.item.bulk, msg.mode, ctx);
  } else if (provider) {
    await provider.open(msg.item, msg.mode, ctx);
  }
  return { ok: true };
}

const storageLock = lockLocalStorage();
storageLock.catch(() => {});
watchNotices();
watchBookmarks();
watchHistory();
watchRecentTabs();
if (__KONKORD_RELOAD_PORT__ != null) startDevReload(__KONKORD_RELOAD_PORT__);

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === CHROME_COMMANDS.palette) void togglePalette(tab);
  else {
    void queryForCommand(command).then((query) => {
      if (query) return togglePalette(tab, query);
    });
  }
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
  void closeOverlaysExcept(tabId);
});

chrome.action.onClicked.addListener((tab) => {
  void togglePalette(tab);
});

chrome.windows.onRemoved.addListener(async (id) => {
  if ((await readKey<number>("session", FALLBACK_KEY)) === id) await chrome.storage.session.remove(FALLBACK_KEY);
});

chrome.runtime.onMessage.addListener((msg: RequestMessage, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return false;
  storageLock
    .then(() => handleMessage(msg, sender))
    .then(sendResponse, (err: unknown) => {
      sendResponse({ error: String(err) });
    });
  return true;
});

