import { isModifierKey } from "../shared/shortcut";
import { byId } from "./dom";
import { CHROME_COMMANDS, chromeShortcuts, SHORTCUTS_PAGE } from "../shared/chrome-commands";
import { loadCommands } from "../shared/commands";
import { el } from "../shared/dom";
import {
  DEFAULT_PALETTE_KEYS,
  PALETTE_KEY_IDS,
  PALETTE_KEY_LABELS,
  chordText,
  formatChord,
  paletteKeyProblem,
  type PaletteKeyId,
  type PaletteKeys,
} from "../shared/palette-keys";
import { IS_MAC, isPrimaryMod } from "../shared/platform";
import { commandText } from "../shared/query";
import { saveSettings, type Settings } from "../shared/settings";

const NOTES: Record<PaletteKeyId, string> = {
  menu: "Feedback, manual, changelog, row style, width and settings",
  keys: "The list of every shortcut",
  rows: "Title only, with description, with info",
  actions: "For the selected result or the picked pages",
  favorite: "Or remove from them",
};

/**
 * Turns a key press into a palette shortcut ("Mod+Shift+B"), or returns
 * null with no ⌘ (Ctrl elsewhere) or no letter or digit. The letter is the
 * one the keyboard layout types, so an AZERTY A records as A; with ⌥ held,
 * which changes the typed character on a Mac, it falls back to the key's
 * place.
 */
function chordFromEvent(e: KeyboardEvent): string | null {
  if (!isPrimaryMod(e)) return null;
  const digit = /^Digit(\d)$/.exec(e.code)?.[1];
  const letter = /^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : /^Key([A-Z])$/.exec(e.code)?.[1];
  const key = digit ?? letter;
  return key ? chordText({ alt: e.altKey, shift: e.shiftKey, key }) : null;
}

/**
 * Draws the Chrome-wide shortcuts as Chrome reports them, read-only.
 */
async function renderChromeKeys(symbol: string): Promise<void> {
  const shortcuts = await chromeShortcuts();
  const rows: [string, string][] = [
    ["Open or close the palette", CHROME_COMMANDS.palette],
    [`Open ${commandText(symbol, "tabs")}`, CHROME_COMMANDS.tabs],
    [`Open ${commandText(symbol, "history")}`, CHROME_COMMANDS.history],
  ];
  byId("chrome-keys").replaceChildren(
    ...rows.map(([label, name]) => {
      const row = el("div", "opt-row");
      row.append(el("span", "opt-label", label), el("span", "opt-kbd", shortcuts.get(name) || "Not set"));
      return row;
    }),
  );
}

/**
 * Sets up the Keyboard tab from the loaded settings: the palette shortcuts
 * to record, Reset and Reset all, the Chrome-wide shortcuts and the link to
 * change them. Returns what the page calls when settings change. The key
 * listener for recording is on the page only while a shortcut records.
 */
export async function initKeyboard(settings: Settings): Promise<{ applySettings(next: Settings): void }> {
  let keys: PaletteKeys = settings.paletteKeys;
  let symbol = settings.commandPrefix;
  let recording: PaletteKeyId | null = null;
  let problem: { id: PaletteKeyId; text: string } | null = null;

  /**
   * Draws one palette shortcut row: what it does, Reset when it differs
   * from the default, the shortcut button that records a new one, and the
   * reason a pressed key was refused.
   */
  function paletteRow(id: PaletteKeyId): HTMLElement[] {
    const row = el("div", "opt-row");
    const text = el("div", "opt-text");
    text.append(el("span", "opt-label", PALETTE_KEY_LABELS[id]), el("span", "opt-note", NOTES[id]));
    row.append(text);
    if (keys[id] !== DEFAULT_PALETTE_KEYS[id] && recording !== id) {
      const reset = el("button", "opt-link", "Reset");
      reset.type = "button";
      reset.title = `Back to ${formatChord(DEFAULT_PALETTE_KEYS[id], IS_MAC)}`;
      reset.addEventListener("click", () => void save({ ...keys, [id]: DEFAULT_PALETTE_KEYS[id] }));
      row.append(reset);
    }
    const button = el("button", "opt-button opt-keycap", recording === id ? "Press keys… esc cancels" : formatChord(keys[id], IS_MAC));
    button.type = "button";
    button.classList.toggle("is-recording", recording === id);
    button.setAttribute("aria-label", `${PALETTE_KEY_LABELS[id]} shortcut: ${formatChord(keys[id], IS_MAC)}. Click to change.`);
    button.addEventListener("click", () => {
      if (recording === id) stopRecording();
      else startRecording(id);
      problem = null;
      render();
    });
    row.append(button);
    const rows = [row];
    if (problem?.id === id) {
      const error = el("div", "opt-row opt-key-problem");
      error.append(el("p", "opt-error", problem.text));
      rows.push(error);
    }
    return rows;
  }

  /**
   * Draws the palette shortcuts and shows Reset all only when one differs
   * from its default.
   */
  function render(): void {
    byId("palette-keys").replaceChildren(...PALETTE_KEY_IDS.flatMap(paletteRow));
    byId("palette-keys-reset").hidden = PALETTE_KEY_IDS.every((id) => keys[id] === DEFAULT_PALETTE_KEYS[id]);
  }

  /**
   * Starts recording a shortcut for one palette key, listening to the
   * keyboard until recording stops.
   */
  function startRecording(id: PaletteKeyId): void {
    if (!recording) document.addEventListener("keydown", onKeyEvent, true);
    recording = id;
  }

  /**
   * Stops recording and stops listening to the keyboard.
   */
  function stopRecording(): void {
    recording = null;
    document.removeEventListener("keydown", onKeyEvent, true);
  }

  /**
   * Saves the palette shortcuts and leaves recording.
   */
  async function save(next: PaletteKeys): Promise<void> {
    keys = next;
    stopRecording();
    problem = null;
    render();
    await saveSettings({ paletteKeys: next });
  }

  /**
   * Hands a key press during recording to onKey.
   */
  function onKeyEvent(e: KeyboardEvent): void {
    void onKey(e);
  }

  /**
   * Takes the keys pressed while a shortcut records: esc cancels, modifier
   * keys alone wait, and anything else is saved when free or explained
   * when refused.
   */
  async function onKey(e: KeyboardEvent): Promise<void> {
    if (!recording) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") {
      stopRecording();
      problem = null;
      render();
      return;
    }
    if (isModifierKey(e.key)) return;
    const id = recording;
    const value = chordFromEvent(e);
    const commands = (await loadCommands())
      .filter((c) => c.shortcut)
      .map((c) => ({ name: commandText(symbol, c.prefix), shortcut: c.shortcut ?? "" }));
    const text = paletteKeyProblem(value ?? "", id, keys, commands);
    if (value && !text) {
      await save({ ...keys, [id]: value });
      return;
    }
    problem = { id, text: text ?? "" };
    render();
  }

  if (!IS_MAC) {
    for (const node of document.querySelectorAll("[data-mod-key]")) node.textContent = "Ctrl";
    for (const node of document.querySelectorAll("[data-alt-key]")) node.textContent = "Alt";
  }
  byId("palette-keys-reset").addEventListener("click", () => void save({ ...DEFAULT_PALETTE_KEYS }));
  byId("chrome-keys-change").addEventListener("click", () => void chrome.tabs.create({ url: SHORTCUTS_PAGE }));
  render();
  await renderChromeKeys(symbol);
  return {
    /**
     * Follows changed settings: the command symbol, and the shortcuts
     * unless one is being recorded.
     */
    applySettings(next) {
      symbol = next.commandPrefix;
      if (recording) return;
      keys = next.paletteKeys;
      render();
      void renderChromeKeys(symbol);
    },
  };
}
