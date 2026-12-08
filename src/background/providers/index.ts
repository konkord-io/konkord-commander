import { parseQuery, type ParsedQuery } from "../../shared/query";
import type { Provider } from "../../shared/types";
import { bookmarksProvider } from "./bookmarks";

export const defaultProvider: Provider = bookmarksProvider;

export const providers: Provider[] = [bookmarksProvider];

/**
 * Picks the provider for a raw palette query, so "/gh foo" reaches a
 * provider registered with prefix "gh" once one is added to the list above.
 */
export function resolveQuery(raw: string): ParsedQuery<Provider> {
  return parseQuery(raw, providers, defaultProvider);
}

/**
 * Looks up a registered provider by id, used when a result is opened.
 */
export function getProvider(id: string): Provider | undefined {
  return providers.find((p) => p.id === id);
}
