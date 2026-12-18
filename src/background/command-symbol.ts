import { DEFAULT_COMMAND_PREFIX, type CommandPrefix } from "../shared/query";
import { loadSettings, watchSettings } from "../shared/settings";

let symbol: CommandPrefix = DEFAULT_COMMAND_PREFIX;

/**
 * Starts following the command symbol chosen in Settings, so code that
 * cannot wait for storage (such as an error message) still words commands
 * the way they are typed. Resolves once the stored choice is loaded.
 */
export function followCommandSymbol(): Promise<void> {
  watchSettings((s) => {
    symbol = s.commandPrefix;
  });
  return loadSettings().then((s) => {
    symbol = s.commandPrefix;
  });
}

/**
 * The symbol commands start with, such as "/" in "/history".
 */
export function commandSymbol(): CommandPrefix {
  return symbol;
}
