import { mountPaletteStyles } from "../ui/background-host";
import "./options.css";
import "./components.css";
import "./tab-appearance.css";
import "./tab-commands.css";
import "./tab-history.css";
import "./tab-keyboard.css";
import "./tab-backup.css";
import { createPalette, type PaletteHandle } from "../ui/palette";
import { ALT_LABEL, resultHints } from "../ui/palette-hints";
import { faviconUrl } from "../shared/favicon";
import { APPEARANCE_KEYS, DEFAULT_SETTINGS, appearanceDefaults, loadSettings, saveSettings, watchSettings, type Settings, type ShownCount } from "../shared/settings";
import { formatChord } from "../shared/palette-keys";
import { IS_MAC } from "../shared/platform";
import type { ResultItem, SearchResponse } from "../shared/types";
import { initCommands } from "./commands";
import { initKeyboard } from "./keyboard";
import { addPageHeads, initTabs } from "./tabs";
import { initSettingsSearch } from "./settings-search";
import { initSteppers, syncSteppers } from "./stepper";
import { initBackup } from "./backup";
import { initHistory } from "./history";
import { fillPageIcons } from "./icons";

const SAMPLES: [string, string, string, number[], number[], string][] = [
  ["GitHub – konkord-io/konkord-commander", "github.com/konkord-io/konkord-commander", "Bookmarks bar / Work", [0, 3], [], "Work"],
  ["Grafana Dashboards", "grafana.example.com/dashboards", "Bookmarks bar / Work", [], [], "Work"],
  ["Hacker News", "news.ycombinator.com", "Bookmarks bar", [], [], "Reading"],
];

/**
 * Builds the fixed sample rows shown in the preview palette, with favicons
 * served by Chrome, in two groups so the Group headers setting shows.
 */
function sampleItems(): ResultItem[] {
  return SAMPLES.map(([title, subtitle, detail, titleMatches, subtitleMatches, group], i) => ({
    id: `sample-${i}`,
    providerId: "preview",
    title,
    subtitle,
    detail,
    iconUrl: faviconUrl(`https://${subtitle}`),
    titleMatches,
    subtitleMatches,
    detailMatches: [],
    group,
  }));
}

/**
 * Sets the options page's own light/dark appearance and colour pair to match
 * the theme and accent settings, so the page previews the choice too, and
 * names the chosen accent beside its swatches.
 */
function applyPageTheme(settings: Settings): void {
  document.documentElement.style.colorScheme =
    settings.theme === "system" ? "light dark" : settings.theme;
  document.documentElement.dataset.accent = settings.accent;
  document.documentElement.style.setProperty("--opt-glow", String(settings.glow / 100));
  const name = document.getElementById("accent-name");
  const swatch = document.querySelector(`input[name="accent"][value="${settings.accent}"]`);
  if (name && swatch) name.textContent = swatch.getAttribute("aria-label") ?? "";
}

/**
 * Words the note under the Palette page's Favorites or Recents control for
 * the count chosen: what Off, All or a number shows before you type, and
 * where the rest are.
 */
function shownNote(list: "favorites" | "recents", count: ShownCount): string {
  const name = list === "favorites" ? "Favorites" : "Recents";
  if (count === "off") return `Not listed; a “${name}” row opens them all.`;
  if (count === "all") return `Every one of your ${list} is listed.`;
  return `The first ${count}${list === "favorites" ? " in your order" : ", newest first"}; the rest are behind “All ${list}”.`;
}

/**
 * Checks the radio buttons and switches that match the given settings,
 * shows Reset to defaults only when an Appearance setting differs from its
 * default, writes the current row style key in the Show info note, the
 * notes under Favorites and Recents for the counts chosen and the favorite
 * key in the Palette page's tip, and writes the page heads' notes with the
 * chosen command symbol.
 */
function syncControls(settings: Settings): void {
  for (const group of document.querySelectorAll<HTMLElement>("[role=radiogroup][data-setting]")) {
    const key = group.dataset.setting as keyof Settings;
    for (const input of group.querySelectorAll<HTMLInputElement>("input[type=radio]")) {
      input.checked = input.value === settings[key];
    }
  }
  for (const input of document.querySelectorAll<HTMLInputElement>("input[type=checkbox][data-setting]")) {
    input.checked = Boolean(settings[input.dataset.setting as keyof Settings]);
  }
  syncSteppers(settings);
  for (const node of document.querySelectorAll(".cmd-sym")) node.textContent = settings.commandPrefix;
  addPageHeads(settings.commandPrefix);
  const reset = document.getElementById("reset-appearance");
  if (reset) reset.hidden = APPEARANCE_KEYS.every((key) => settings[key] === DEFAULT_SETTINGS[key]);
  const rowsKey = document.getElementById("rows-key");
  if (rowsKey) rowsKey.textContent = formatChord(settings.paletteKeys.rows, IS_MAC);
  for (const node of document.querySelectorAll<HTMLElement>("[data-shown-note]")) {
    const key = node.dataset.shownNote === "recentsShown" ? "recentsShown" : "favoritesShown";
    node.textContent = shownNote(key === "recentsShown" ? "recents" : "favorites", settings[key]);
  }
  const favoriteKey = document.getElementById("favorite-key");
  if (favoriteKey) favoriteKey.textContent = formatChord(settings.paletteKeys.favorite, IS_MAC);
  const moveKeys = document.getElementById("favorite-move-keys");
  if (moveKeys) moveKeys.textContent = `${ALT_LABEL}↑ and ${ALT_LABEL}↓`;
  const note = document.getElementById("open-mode-note");
  if (note) {
    const [, primary, shift] = resultHints(settings.openMode);
    note.textContent = `${primary[0]} ${primary[1].toLowerCase()} · ${shift[0]} ${shift[1].toLowerCase()}`;
  }
}

/**
 * Writes the installed version under the name at the top of the sidebar,
 * read from the extension's manifest so it always matches what Chrome runs.
 */
function showVersion(): void {
  const node = document.getElementById("settings-version");
  if (node) node.textContent = `Version ${chrome.runtime.getManifest().version}`;
}

/**
 * Saves a setting as soon as a control changes; the storage change event
 * then updates the preview and any open palette.
 */
function wireControls(): void {
  for (const group of document.querySelectorAll<HTMLElement>("[role=radiogroup][data-setting]")) {
    const key = group.dataset.setting as keyof Settings;
    group.addEventListener("change", (e) => {
      const input = e.target as HTMLInputElement;
      void saveSettings({ [key]: input.value } as Partial<Settings>);
    });
  }
  for (const input of document.querySelectorAll<HTMLInputElement>("input[type=checkbox][data-setting]")) {
    const key = input.dataset.setting as keyof Settings;
    input.addEventListener("change", () => void saveSettings({ [key]: input.checked } as Partial<Settings>));
  }
  document.getElementById("reset-appearance")?.addEventListener("click", () => {
    if (confirm("Reset theme, colour, density, width, blur, dimming and transparency to their defaults?")) {
      void saveSettings(appearanceDefaults());
    }
  });
  initSteppers();
}

/**
 * Mounts a non-interactive palette in a shadow root so it renders exactly
 * like the in-page overlay, using the sample rows.
 */
function mountPreview(container: HTMLElement, settings: Settings): PaletteHandle {
  const shadow = container.attachShadow({ mode: "open" });
  mountPaletteStyles(shadow);
  const items = sampleItems();
  return createPalette(shadow, {
    variant: "preview",
    settings,
    search: async (_query, seq): Promise<SearchResponse> => ({
      seq,
      providerId: "preview",
      providerLabel: "Bookmarks",
      placeholder: "Search bookmarks",
      items,
    }),
    open: async () => {},
    onClose: () => {},
    openSettings: () => {},
  });
}

/**
 * Starts the options page: sets up the sidebar and its search, loads the settings, reflects them in the
 * controls, the page theme and the preview, and keeps all three in step
 * with later changes, including ones synced from another computer.
 */
async function main(): Promise<void> {
  initTabs();
  initSettingsSearch();
  showVersion();
  fillPageIcons();
  initBackup();
  const settings = await loadSettings();
  syncControls(settings);
  applyPageTheme(settings);
  wireControls();
  const previewEl = document.getElementById("preview");
  const preview = previewEl ? mountPreview(previewEl, settings) : null;
  const history = initHistory(settings);
  const followers: { applySettings(next: Settings): void }[] = [history];
  watchSettings((next) => {
    syncControls(next);
    applyPageTheme(next);
    preview?.applySettings(next);
    for (const follower of followers) follower.applySettings(next);
  });
  followers.push(await initCommands(settings), await initKeyboard(settings));
}

void main();
