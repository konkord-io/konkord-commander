import type { OpenContext } from "../shared/types";
import { getActiveNormalTab, getTab } from "./open";

/**
 * Leaves out tabs that belong to an incognito window, so they are never
 * listed in /tabs or noted in Recents.
 */
export function dropIncognito<T extends { incognito?: boolean }>(tabs: T[]): T[] {
  return tabs.filter((t) => !t.incognito);
}

/**
 * Tells whether the palette was opened from an incognito tab, in which case
 * what is opened must not be remembered in Recents. Uses the tab the
 * palette came from, or else the active tab of the last focused normal
 * window.
 */
export async function openedFromIncognito(ctx: OpenContext): Promise<boolean> {
  const tab = (await getTab(ctx.tabId)) ?? (await getActiveNormalTab());
  return tab?.incognito === true;
}
