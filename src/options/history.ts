import { el } from "../shared/dom";
import {
  compileExcludes,
  EXCLUDE_EXAMPLE,
  HISTORY_DAYS,
  HISTORY_POOL_SIZE,
  splitExcludes,
} from "../shared/history-filters";
import {
  compileStackRules,
  MAX_HISTORY_STACKS,
  MAX_STACK_NAME,
  normalizeStackRules,
  STACK_EXAMPLE_NAME,
  STACK_EXAMPLE_PATTERN,
  STACK_EXAMPLE_PREFIX,
  stackOf,
  type StackMatch,
  type StackRule,
} from "../shared/history-stacks";
import { saveSettings, type Settings } from "../shared/settings";
import { button, byId } from "./dom";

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
 * Tells what each stack rule would gather from the last 30 days, in the
 * order /history applies them (a page joins the first rule it matches):
 * how many pages, and into how many stacks when the pattern has a group.
 * A rule whose pattern does not compile gets the browser's error instead.
 */
async function stackCounts(rules: StackRule[]): Promise<string[]> {
  const compiled = compileStackRules(rules);
  const urls = compiled.some((r) => r.matcher) ? await loadRecentUrls() : [];
  const pages = compiled.map(() => 0);
  const stacks = compiled.map(() => new Set<string>());
  for (const url of urls) {
    const stack = stackOf(url, compiled);
    if (!stack) continue;
    const i = Number(stack.key.slice(0, stack.key.indexOf(":")));
    pages[i] += 1;
    stacks[i].add(stack.key);
  }
  return compiled.map((r, i) => {
    if (r.error) return `Not valid: ${r.error}`;
    if (!r.matcher) return "";
    const n = pages[i] === 1 ? "1 page" : `${pages[i]} pages`;
    return stacks[i].size > 1 ? `Stacks ${n} into ${stacks[i].size} stacks` : `Stacks ${n}`;
  });
}

/**
 * Wires the History tab's stack editor: one row per stack with its name,
 * how it matches (Start of URL or Regular expression), its URL pattern
 * and what it would gather from recent history, plus Add
 * stack and Remove. Saves the stacks shortly after an edit. Returns a
 * hook the page calls when settings change, which shows stacks changed
 * elsewhere unless you are editing them.
 */
function initStacks(settings: Settings): (next: Settings) => void {
  const box = byId<HTMLElement>("history-stacks");
  const add = byId<HTMLButtonElement>("history-add-stack");
  let rows: StackRule[] = settings.historyStacks.map((r) => ({ ...r }));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const statuses: HTMLElement[] = [];

  /**
   * Shows each row's count or error under its fields.
   */
  const refreshStatus = async (): Promise<void> => {
    const texts = await stackCounts(rows);
    texts.forEach((text, i) => {
      const status = statuses[i];
      if (!status) return;
      status.textContent = text;
      status.classList.toggle("opt-bad", text.startsWith("Not valid"));
      status.classList.toggle("opt-good", !!text && !text.startsWith("Not valid"));
    });
  };

  /**
   * Saves the stacks that have a pattern, shortly after the last edit.
   */
  const save = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => void saveSettings({ historyStacks: normalizeStackRules(rows) }), SAVE_DELAY_MS);
  };

  /**
   * Builds a stack row's Match choice, Start of URL or Regular expression,
   * which also switches the pattern field's example.
   */
  const matchChoice = (row: StackRule, pattern: HTMLInputElement, first: boolean): HTMLSelectElement => {
    const select = el("select", "opt-input opt-stack-match");
    select.setAttribute("aria-label", "Match");
    for (const [value, label] of [["prefix", "Start of URL"], ["regex", "Regular expression"]] as const) {
      const option = el("option", undefined, label);
      option.value = value;
      select.append(option);
    }
    select.value = row.match;
    /**
     * Shows an example pattern of the chosen kind in the empty first row.
     */
    const syncPlaceholder = (): void => {
      pattern.placeholder = !first ? "URL pattern" : row.match === "prefix" ? STACK_EXAMPLE_PREFIX : STACK_EXAMPLE_PATTERN;
    };
    select.addEventListener("change", () => {
      row.match = select.value as StackMatch;
      syncPlaceholder();
      void refreshStatus();
      save();
    });
    syncPlaceholder();
    return select;
  };

  /**
   * Builds one text field of a stack row that updates the row as you type.
   */
  const field = (row: StackRule, key: "name" | "pattern", className: string, label: string, placeholder: string): HTMLInputElement => {
    const input = el("input", `opt-input ${className}`);
    input.value = row[key];
    input.placeholder = placeholder;
    input.spellcheck = false;
    input.autocomplete = "off";
    if (key === "name") input.maxLength = MAX_STACK_NAME;
    input.setAttribute("aria-label", label);
    input.addEventListener("input", () => {
      row[key] = input.value;
      void refreshStatus();
      save();
    });
    return input;
  };

  /**
   * Draws every stack row, and hides Add stack once the list is full.
   */
  const render = (): void => {
    statuses.length = 0;
    box.replaceChildren(
      ...rows.map((row, i) => {
        const item = el("div", "opt-stack");
        const line = el("div", "opt-stack-line");
        const pattern = field(row, "pattern", "opt-stack-pattern", "URL pattern", "");
        line.append(
          field(row, "name", "opt-stack-name", "Stack name", i === 0 ? STACK_EXAMPLE_NAME : "Name"),
          matchChoice(row, pattern, i === 0),
          button("Remove", () => {
            rows = rows.filter((r) => r !== row);
            render();
            save();
          }, "opt-button opt-danger"),
        );
        const status = el("span", "opt-note opt-stack-status");
        status.setAttribute("aria-live", "polite");
        statuses.push(status);
        item.append(line, pattern, status);
        return item;
      }),
    );
    add.hidden = rows.length >= MAX_HISTORY_STACKS;
    void refreshStatus();
  };

  add.addEventListener("click", () => {
    rows.push({ name: "", pattern: "", match: "prefix" });
    render();
    box.querySelector<HTMLInputElement>(".opt-stack:last-child .opt-stack-name")?.focus();
  });
  render();

  return (next) => {
    if (box.contains(document.activeElement)) return;
    if (JSON.stringify(normalizeStackRules(rows)) === JSON.stringify(next.historyStacks)) return;
    rows = next.historyStacks.map((r) => ({ ...r }));
    render();
  };
}

/**
 * Wires the History tab's stacks and exclude filters (the sort strategy
 * and Show stacks radio buttons are saved like every other setting, and
 * Never stack greys out the stack list): shows the saved
 * filters, checks each line as you type, and saves the list shortly after
 * typing stops. Returns a hook the page calls when settings change, which
 * refreshes the stacks and filters unless you are editing them.
 */
export function initHistory(settings: Settings): { applySettings(next: Settings): void } {
  const input = byId<HTMLTextAreaElement>("history-excludes");
  const status = byId<HTMLElement>("history-excludes-status");
  const applyStacks = initStacks(settings);
  const rules = byId<HTMLFieldSetElement>("history-stack-rules");
  rules.disabled = settings.historyStackMode === "never";
  for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="historyStackMode"]')) {
    radio.addEventListener("change", () => {
      if (radio.checked) rules.disabled = radio.value === "never";
    });
  }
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
     * Shows stacks and filters changed on another computer or by an
     * import, leaving them alone while you edit them so typing is never
     * interrupted.
     */
    applySettings(next) {
      rules.disabled = next.historyStackMode === "never";
      applyStacks(next);
      if (document.activeElement === input) return;
      const text = next.historyExcludes.join("\n");
      if (splitExcludes(input.value).join("\n") === text) return;
      input.value = text;
      void renderStatus(status, text);
    },
  };
}
