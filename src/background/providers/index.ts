import { loadCommands, watchCommands, type CommandConfig, type CommandInfo } from "../../shared/commands";
import { parseQuery, type ParsedQuery } from "../../shared/query";
import type { Provider } from "../../shared/types";
import { createGithubProvider } from "../github/provider";
import { bookmarksProvider, createBookmarksProvider } from "./bookmarks";

export const defaultProvider: Provider = bookmarksProvider;

let custom: Provider[] = [];
let commandInfos: CommandInfo[] = [];

/**
 * Builds the provider for one configured command from its type and
 * settings.
 */
function toProvider(cmd: CommandConfig): Provider {
  if (cmd.type === "github") {
    return createGithubProvider(cmd);
  }
  return createBookmarksProvider({
    id: cmd.id,
    label: cmd.label,
    prefix: cmd.prefix,
    folderIds: cmd.bookmarks?.folderIds ?? [],
  });
}

/**
 * Replaces the custom providers with ones built from the given commands.
 */
function apply(commands: CommandConfig[]): void {
  custom = commands.map(toProvider);
  commandInfos = commands.map(({ id, prefix, label, type, shortcut }) => ({ id, prefix, label, type, shortcut }));
}

let ready: Promise<void> = loadCommands().then(apply);
watchCommands((commands) => {
  ready = Promise.resolve(apply(commands));
});

/**
 * Lists every provider: the default bookmark search plus one per command.
 */
function all(): Provider[] {
  return [defaultProvider, ...custom];
}

/**
 * Picks the provider for a raw palette query, so "/gha porter" reaches the
 * command with prefix "gha".
 */
export async function resolveQuery(raw: string): Promise<ParsedQuery<Provider>> {
  await ready;
  return parseQuery(raw, all(), defaultProvider);
}

/**
 * Looks up a provider by id, used when a result is opened or acted on.
 */
export async function getProvider(id: string): Promise<Provider | undefined> {
  await ready;
  return all().find((p) => p.id === id);
}

/**
 * Lists the configured commands for the palette's "/" menu.
 */
export async function listCommands(): Promise<CommandInfo[]> {
  await ready;
  return commandInfos;
}
