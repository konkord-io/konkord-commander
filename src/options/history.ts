import type { HistorySort } from "../shared/history-rank";
import type { HistoryStackMode } from "../shared/history-stacks";
import type { Settings } from "../shared/settings";
import { byId } from "./dom";
import { initAutostackSkip } from "./history-autostack";
import { initExcludes } from "./history-excludes";
import { initStacks } from "./history-stacks";

const SORT_TEXT: Record<HistorySort, string> = {
  frecency: "Pages you open often and recently first.",
  match: "Closest match to your words first.",
  url: "Closest address first, shortest on top.",
  recent: "Newest visit first.",
};

const FOLD_TEXT: Record<HistoryStackMode, string> = {
  always: "Every stack folds into one row.",
  several: "Stacks of up to 3 pages stay open.",
  never: "No stacks; every page is its own row.",
};

/**
 * Shows the line under the sort and fold switches that explains the
 * current choice, dims your stacks and Autostack while stacking is off,
 * and dims the page count and Never autostack while Autostack is off.
 */
function describeChoices(settings: Settings): void {
  const never = settings.historyStackMode === "never";
  byId("history-sort-desc").textContent = SORT_TEXT[settings.historySort];
  byId("history-fold-desc").textContent = FOLD_TEXT[settings.historyStackMode];
  byId("history-stacks").classList.toggle("opt-dim", never);
  byId("history-autostack").classList.toggle("opt-dim", never);
  byId("history-autostack-min-row").classList.toggle("opt-dim", !settings.historyAutostack);
  byId("history-autostack-skip").classList.toggle("opt-dim", !settings.historyAutostack);
}

/**
 * Wires the History tab (the sort and fold switches, the Autostack switch
 * and its page count are saved like every other setting): the explanation
 * of each choice, your stacks, the sites never autostacked and the hidden
 * pages. Returns a hook the page calls when settings change, which
 * shows changes made elsewhere without disturbing an open form.
 */
export function initHistory(settings: Settings): { applySettings(next: Settings): void } {
  describeChoices(settings);
  const applyStacks = initStacks(settings);
  const applyExcludes = initExcludes(settings);
  const applySkip = initAutostackSkip(settings);
  return {
    /**
     * Shows settings changed here, on another computer or by an import.
     */
    applySettings(next) {
      describeChoices(next);
      applyStacks(next);
      applyExcludes(next);
      applySkip(next);
    },
  };
}

