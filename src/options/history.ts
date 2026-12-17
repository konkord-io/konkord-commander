import { el } from "../shared/dom";
import {
  compileExcludes,
  EXCLUDE_EXAMPLE,
  HISTORY_DAYS,
  HISTORY_POOL_SIZE,
  splitExcludes,
} from "../shared/history-filters";
import { HISTORY_SORT_NOTES } from "../shared/history-rank";
import { saveSettings, type Settings } from "../shared/settings";
import { byId } from "./dom";

const SAVE_DELAY_MS = 500;
const DAY_MS = 24 * 60 * 60 * 1000;

let recentUrls: Promise<string[]> | null = null;

/**
 * Reads the URLs of the pages /history searches, the last 30 days, once
 * per visit to the settings page, so each filter can show how many it hides.
 */
function loadRecentUrls(): Promise<string[]> {
  recentUrls ??= chrome.history
    .search({ text: "", startTime: Date.now() - HISTORY_DAYS * DAY_MS, maxResults: HISTORY_POOL_SIZE })
    .then((items) => items.map((i) => i.url ?? "").filter(Boolean));
  return recentUrls;
}

/**
 * Lists every filter under the text area: valid ones with how many recent
 * pages they hide, invalid ones with the browser's error message.
 */
async function renderStatus(list: HTMLElement, text: string): Promise<void> {
  const lines = compileExcludes(splitExcludes(text));
  const urls = lines.some((l) => l.regex) ? await loadRecentUrls() : [];
  list.replaceChildren(
    ...lines.map((l) => {
      const item = el("li");
      item.append(el("code", undefined, l.source));
      if (l.regex) {
        const regex = l.regex;
        const hidden = urls.filter((u) => regex.test(u)).length;
        item.append(el("span", "opt-good", hidden === 1 ? "hides 1 page" : `hides ${hidden} pages`));
      } else {
        item.append(el("span", "opt-bad", `Not valid: ${l.error}`));
      }
      return item;
    }),
  );
}

/**
 * Wires the History tab: explains the chosen sort strategy (the radio
 * buttons themselves are saved like every other setting), shows the saved
 * exclude filters, checks each line as you type, and saves the list
 * shortly after typing stops. Returns a hook the page calls when settings
 * change, which updates the explanation and refreshes the filters unless
 * you are editing them.
 */
export function initHistory(settings: Settings): { applySettings(next: Settings): void } {
  const input = byId<HTMLTextAreaElement>("history-excludes");
  const status = byId<HTMLElement>("history-excludes-status");
  const sortNote = byId<HTMLElement>("history-sort-note");
  sortNote.textContent = HISTORY_SORT_NOTES[settings.historySort];
  input.placeholder = EXCLUDE_EXAMPLE;
  input.value = settings.historyExcludes.join("\n");
  void renderStatus(status, input.value);

  let timer: ReturnType<typeof setTimeout> | undefined;
  input.addEventListener("input", () => {
    void renderStatus(status, input.value);
    clearTimeout(timer);
    timer = setTimeout(() => void saveSettings({ historyExcludes: splitExcludes(input.value) }), SAVE_DELAY_MS);
  });

  return {
    /**
     * Shows the new sort strategy's explanation and filters changed on
     * another computer or by an import, leaving the text alone while it has
     * focus so typing is never interrupted.
     */
    applySettings(next) {
      sortNote.textContent = HISTORY_SORT_NOTES[next.historySort];
      if (document.activeElement === input) return;
      const text = next.historyExcludes.join("\n");
      if (splitExcludes(input.value).join("\n") === text) return;
      input.value = text;
      void renderStatus(status, text);
    },
  };
}
