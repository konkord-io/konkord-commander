import { formatChord } from "../shared/palette-keys";
import { IS_MAC } from "../shared/platform";
import type { CommandPrefix } from "../shared/query";
import { DEFAULT_SETTINGS, loadSettings, watchSettings, type Settings } from "../shared/settings";

let settings: Settings = DEFAULT_SETTINGS;

/**
 * Starts following the stored settings, so code that cannot wait for
 * storage (such as an error message or a row's text) still words commands
 * and keys the way they are set. Resolves once the stored settings are
 * loaded.
 */
export function followSettings(): Promise<void> {
  watchSettings((s) => {
    settings = s;
  });
  return loadSettings().then((s) => {
    settings = s;
  });
}

/**
 * The settings as last loaded or synced.
 */
export function liveSettings(): Settings {
  return settings;
}

/**
 * The symbol commands start with, such as "/" in "/history".
 */
export function commandSymbol(): CommandPrefix {
  return settings.commandPrefix;
}

/**
 * The key that opens a result's actions, as set in Settings → Keyboard and
 * written for this platform, such as "⌘K".
 */
export function actionsKeyLabel(): string {
  return formatChord(settings.paletteKeys.actions, IS_MAC);
}
