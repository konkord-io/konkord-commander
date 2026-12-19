import type { HistorySort } from "../shared/history-rank";
import type { HistoryStackMode } from "../shared/history-stacks";
import type { Settings } from "../shared/settings";
import { byId } from "./dom";
import { initExcludes } from "./history-excludes";
import { initStacks } from "./history-stacks";

const SORT_TEXT: Record<HistorySort, string> = {
  frecency: "Good matches you open often and recently come first. A poor match never beats a clearly better one.",
  match: "The closest match to your words comes first; the title counts most. Ties go to the newest visit.",
  url: "The closest match to the address comes first, shortest address on top, so a site comes before its subpages.",
  recent: "Every page that matches all your words, newest visit first, however well it matches.",
};

const FOLD_TEXT: Record<HistoryStackMode, string> = {
  always: "A stack with two or more pages shows as one row; ↵ opens it.",
  several: "Stacks with up to three pages show their pages; bigger ones fold into one row.",
  never: "Every page is its own row. Your stacks are kept for when you turn this back on.",
};

/**
 * Shows the line under the sort and fold switches that explains the
 * current choice, and dims the stacks while stacking is off.
 */
function describeChoices(settings: Settings): void {
  byId("history-sort-desc").textContent = SORT_TEXT[settings.historySort];
  byId("history-fold-desc").textContent = FOLD_TEXT[settings.historyStackMode];
  byId("history-stacks").classList.toggle("opt-dim", settings.historyStackMode === "never");
}

/**
 * Wires the History tab (the sort and fold switches are saved like every
 * other setting): the explanation of each choice, the stacks and the
 * hidden pages. Returns a hook the page calls when settings change, which
 * shows changes made elsewhere without disturbing an open form.
 */
export function initHistory(settings: Settings): { applySettings(next: Settings): void } {
  describeChoices(settings);
  const applyStacks = initStacks(settings);
  const applyExcludes = initExcludes(settings);
  return {
    /**
     * Shows settings changed here, on another computer or by an import.
     */
    applySettings(next) {
      describeChoices(next);
      applyStacks(next);
      applyExcludes(next);
    },
  };
}

