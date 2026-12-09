import { backupFileName, backupToJson, describeBackup, parseBackup, type Backup } from "../shared/backup";
import { loadCommands, saveCommands } from "../shared/commands";
import { loadFavorites, replaceFavorites } from "../shared/favorites";
import { request } from "../shared/messaging";
import { loadSettings, saveSettings } from "../shared/settings";
import { loadAllTokens, replaceAllTokens, type OwnerTokens } from "../shared/tokens";

/**
 * Finds an element of the Backup tab by id.
 */
function byId<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

/**
 * Hands a text file to the browser as a download.
 */
function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Collects everything a settings file holds from storage, with the GitHub
 * tokens only when asked to.
 */
async function collect(withTokens: boolean): Promise<Backup> {
  const [settings, commands, favorites, tokens] = await Promise.all([loadSettings(), loadCommands(), loadFavorites(), loadAllTokens()]);
  return withTokens ? { settings, commands, favorites, tokens } : { settings, commands, favorites };
}

/**
 * Picks the tokens to keep after an import: the file's when it has them,
 * otherwise the ones this computer already has for the imported commands.
 * Tokens of commands that are gone are dropped either way.
 */
export function tokensAfterImport(
  backup: Backup,
  current: Record<string, OwnerTokens>,
): Record<string, OwnerTokens> {
  const source = backup.tokens ?? current;
  return Object.fromEntries(backup.commands.filter((c) => source[c.id]).map((c) => [c.id, source[c.id]]));
}

/**
 * Replaces settings, commands, favorites and tokens with a file's, then
 * clears the GitHub repo caches so the imported commands fetch fresh lists.
 */
async function apply(backup: Backup): Promise<void> {
  const tokens = tokensAfterImport(backup, await loadAllTokens());
  await saveSettings(backup.settings);
  await saveCommands(backup.commands);
  await replaceFavorites(backup.favorites);
  await replaceAllTokens(tokens);
  await Promise.all(backup.commands.filter((c) => c.type === "github").map((c) => request({ type: "clearRepoCache", commandId: c.id })));
}

/**
 * Wires the Backup tab. Export downloads a settings file, first asking
 * whether to include GitHub tokens when there are any. Import reads a
 * chosen file, says what it holds, and replaces everything only after
 * confirming, then reloads the page to show the imported state.
 */
export function initBackup(): void {
  const status = byId<HTMLParagraphElement>("backup-status");
  const ask = byId<HTMLDivElement>("backup-ask");
  const confirmRow = byId<HTMLDivElement>("backup-confirm");
  const summary = byId<HTMLParagraphElement>("backup-summary");
  const fileInput = byId<HTMLInputElement>("backup-file");
  let pending: Backup | null = null;

  /**
   * Shows a message under the buttons, in red for problems.
   */
  const say = (text: string, error = false): void => {
    status.textContent = text;
    status.classList.toggle("opt-error", error);
  };

  /**
   * Downloads the settings file, with or without tokens.
   */
  const exportFile = async (withTokens: boolean): Promise<void> => {
    ask.hidden = true;
    const backup = await collect(withTokens);
    download(backupFileName(), backupToJson(backup));
    say(withTokens ? "Exported with GitHub tokens. Keep the file somewhere safe." : "Exported.");
  };

  byId("backup-export").addEventListener("click", async () => {
    confirmRow.hidden = true;
    say("");
    const tokens = await loadAllTokens();
    if (Object.keys(tokens).length > 0) ask.hidden = false;
    else await exportFile(false);
  });
  byId("backup-without-tokens").addEventListener("click", () => void exportFile(false));
  byId("backup-with-tokens").addEventListener("click", () => void exportFile(true));

  byId("backup-import").addEventListener("click", () => {
    ask.hidden = true;
    fileInput.value = "";
    fileInput.click();
  });
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      pending = parseBackup(await file.text());
    } catch (err) {
      pending = null;
      confirmRow.hidden = true;
      say((err as Error).message, true);
      return;
    }
    say("");
    summary.textContent = `“${file.name}” holds ${describeBackup(pending)}. Importing replaces your current settings, commands and favorites.${
      pending.tokens ? "" : " Your GitHub tokens are kept for commands that are in the file."
    }`;
    confirmRow.hidden = false;
    byId("backup-replace").focus();
  });
  byId("backup-cancel").addEventListener("click", () => {
    pending = null;
    confirmRow.hidden = true;
  });
  byId("backup-replace").addEventListener("click", async () => {
    if (!pending) return;
    try {
      await apply(pending);
      location.hash = "backup";
      location.reload();
    } catch (err) {
      say(`Import failed: ${(err as Error).message}`, true);
    }
  });
}
