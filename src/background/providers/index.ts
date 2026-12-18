import { BUILTIN_LABELS, BUILTIN_PREFIXES, loadCommands, watchCommands, type CommandConfig, type CommandInfo } from "../../shared/commands";
import { commandText, parseQuery, type ParsedQuery } from "../../shared/query";
import { commandSymbol, followCommandSymbol } from "../command-symbol";
import type { Provider } from "../../shared/types";
import { createGithubProvider } from "../github/provider";
import { createCustomSourceProvider } from "../custom/provider";
import { bookmarksProvider, createBookmarksProvider } from "./bookmarks";
import { CHROME_COMMANDS } from "../chrome-commands";
import { aboutProvider } from "./about";
import { historyProvider } from "./history";
import { keysProvider } from "./keys";
import { settingsProvider } from "./settings";
import { tabsProvider } from "./tabs";

const defaultProvider: Provider = bookmarksProvider;

const BUILTINS: { provider: Provider; info: Omit<CommandInfo, "shortcutLabel">; command?: string }[] = [
  {
    provider: tabsProvider,
    info: { id: tabsProvider.id, prefix: BUILTIN_PREFIXES[0], label: BUILTIN_LABELS.tabs, type: BUILTIN_PREFIXES[0] },
    command: CHROME_COMMANDS.tabs,
  },
  {
    provider: historyProvider,
    info: { id: historyProvider.id, prefix: BUILTIN_PREFIXES[1], label: BUILTIN_LABELS.history, type: BUILTIN_PREFIXES[1] },
    command: CHROME_COMMANDS.history,
  },
  {
    provider: settingsProvider,
    info: { id: settingsProvider.id, prefix: BUILTIN_PREFIXES[3], label: BUILTIN_LABELS.settings, type: BUILTIN_PREFIXES[3] },
  },
  {
    provider: keysProvider,
    info: { id: keysProvider.id, prefix: BUILTIN_PREFIXES[4], label: BUILTIN_LABELS.keys, type: BUILTIN_PREFIXES[4] },
  },
  {
    provider: aboutProvider,
    info: { id: aboutProvider.id, prefix: BUILTIN_PREFIXES[2], label: BUILTIN_LABELS.about, type: BUILTIN_PREFIXES[2] },
  },
];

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
  if (cmd.type === "custom") {
    return createCustomSourceProvider(cmd);
  }
  return createBookmarksProvider({
    id: cmd.id,
    label: cmd.label,
    prefix: cmd.prefix,
    folderIds: cmd.bookmarks?.folderIds ?? [],
    grouped: cmd.bookmarks?.grouped === true,
  });
}

/**
 * Replaces the custom providers with ones built from the given commands.
 */
function apply(commands: CommandConfig[]): void {
  custom = commands.map(toProvider);
  commandInfos = commands.map(({ id, prefix, label, type, shortcut }) => ({ id, prefix, label, type, shortcut }));
}

const symbolReady = followCommandSymbol();
let ready: Promise<void> = Promise.all([loadCommands().then(apply), symbolReady]).then(() => undefined);
watchCommands((commands) => {
  ready = symbolReady.then(() => apply(commands));
});

/**
 * Lists every provider: the default bookmark search, one per configured
 * command, and the built-in /tabs, /history and /about.
 */
function all(): Provider[] {
  return [defaultProvider, ...custom, ...BUILTINS.map((b) => b.provider)];
}

/**
 * Picks the provider for a raw palette query, so "/gha porter" (or
 * ">gha porter" with another command symbol) reaches the command with
 * prefix "gha".
 */
export async function resolveQuery(raw: string): Promise<ParsedQuery<Provider>> {
  await ready;
  return parseQuery(raw, all(), defaultProvider, commandSymbol());
}

/**
 * Looks up a provider by id, used when a result is opened or acted on.
 */
export async function getProvider(id: string): Promise<Provider | undefined> {
  await ready;
  return all().find((p) => p.id === id);
}

/**
 * Lists the commands for the palette's "/" menu: the configured ones, then
 * the built-in ones with the Chrome shortcut that opens each directly, as
 * Chrome shows it (the person may have changed or removed it).
 */
export async function listCommands(): Promise<CommandInfo[]> {
  await ready;
  const keys = new Map((await chrome.commands.getAll()).map((c) => [c.name, c.shortcut]));
  const builtins = BUILTINS.map((b): CommandInfo => ({ ...b.info, shortcutLabel: (b.command && keys.get(b.command)) || undefined }));
  return [...commandInfos, ...builtins];
}

/**
 * Gives the query a built-in Chrome shortcut opens the palette with, such
 * as "/tabs " for the open-tabs shortcut (written with the chosen command
 * symbol), or undefined for any other.
 */
export async function queryForCommand(command: string): Promise<string | undefined> {
  await ready;
  const builtin = BUILTINS.find((b) => b.command === command);
  return builtin ? `${commandText(commandSymbol(), builtin.info.prefix)} ` : undefined;
}
