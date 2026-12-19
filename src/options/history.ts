import { isSaveChord, SAVE_KEY } from "../shared/platform";
import { el } from "../shared/dom";
import {
  compileExcludes,
  describeExclude,
  EXCLUDE_EXAMPLE,
  excludePatternFor,
  HISTORY_DAYS,
  HISTORY_POOL_SIZE,
  MAX_HISTORY_EXCLUDES,
  splitExcludes,
} from "../shared/history-filters";
import {
  compileStackRules,
  MAX_HISTORY_STACKS,
  MAX_STACK_NAME,
  normalizeStackRules,
  previewStack,
  STACK_EXAMPLE_PATTERN,
  STACK_EXAMPLE_PREFIX,
  stackOf,
  type HistoryStackMode,
  type StackRule,
} from "../shared/history-stacks";
import type { HistorySort } from "../shared/history-rank";
import { saveSettings, type Settings } from "../shared/settings";
import { hideChoices } from "../ui/exclude-form";
import { button, byId } from "./dom";
import { iconTile } from "./icons";

const SAVE_DELAY_MS = 500;
const PREVIEW_DELAY_MS = 150;
const DAY_MS = 24 * 60 * 60 * 1000;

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

let recentUrls: Promise<string[]> | null = null;

/**
 * Reads the URLs of the pages /history searches, the last 30 days, once
 * per visit to the settings page, so each rule can show what it covers.
 */
function loadRecentUrls(): Promise<string[]> {
  recentUrls ??= chrome.history
    .search({ text: "", startTime: Date.now() - HISTORY_DAYS * DAY_MS, maxResults: HISTORY_POOL_SIZE })
    .then((items) => items.map((i) => i.url ?? "").filter(Boolean));
  return recentUrls;
}

/**
 * Says how many pages, with the right singular or plural word.
 */
function pages(n: number): string {
  return n === 1 ? "1 page" : `${n} pages`;
}

/**
 * Builds a labelled text field in the settings page's boxed style.
 */
function boxField(label: string, value: string, mono: boolean): { box: HTMLLabelElement; input: HTMLInputElement; caption: HTMLElement } {
  const box = el("label", "opt-box");
  const caption = el("small", undefined, label);
  const input = el("input", mono ? "opt-mono" : "");
  input.value = value;
  input.spellcheck = false;
  input.autocomplete = "off";
  box.append(caption, input);
  return { box, input, caption };
}

/**
 * Builds the list of example addresses under a rule's form, with the part
 * the rule matches marked.
 */
function matchList(examples: { text: string; start: number; end: number }[], more: string): HTMLElement {
  const list = el("ul", "opt-matches");
  for (const ex of examples) {
    const item = el("li");
    item.append(ex.text.slice(0, ex.start), el("mark", undefined, ex.text.slice(ex.start, ex.end)), ex.text.slice(ex.end));
    list.append(item);
  }
  if (more) list.append(el("li", "opt-more-matches", more));
  return list;
}

/**
 * Builds the bottom row of a rule's form: a note or link on the left, then
 * the buttons.
 */
function formActions(left: HTMLElement, buttons: HTMLElement[]): HTMLElement {
  const row = el("div", "opt-row opt-actions");
  row.append(left, ...buttons);
  return row;
}

/**
 * Wires the Stacks section: one row per stack with what it gathers from
 * recent history, and a form for adding or changing a stack that previews
 * the pages it would take. Returns a hook the page calls when settings
 * change.
 */
function initStacks(settings: Settings): (next: Settings) => void {
  const card = byId<HTMLElement>("history-stacks");
  const add = byId<HTMLButtonElement>("history-add-stack");
  let rules: StackRule[] = settings.historyStacks;
  let editingIndex: number | null = null;
  let form: HTMLElement | null = null;

  /**
   * Fills in a stack row's count: pages and stacks it gathers, or that the
   * pattern is not valid.
   */
  const fillCount = async (target: HTMLElement, index: number): Promise<void> => {
    const compiled = compileStackRules(rules);
    if (compiled[index].error) {
      target.textContent = "Not valid";
      target.classList.add("opt-bad");
      return;
    }
    const urls = await loadRecentUrls();
    const keys = new Set<string>();
    let n = 0;
    for (const url of urls) {
      const stack = stackOf(url, compiled);
      if (!stack || !stack.key.startsWith(`${index}:`)) continue;
      n += 1;
      keys.add(stack.key);
    }
    target.textContent = keys.size > 1 ? `${pages(n)} · ${keys.size} stacks` : pages(n);
  };

  /**
   * Builds one stack's row, which opens the form for changing it.
   */
  const stackRow = (rule: StackRule, index: number): HTMLElement => {
    const row = el("button", "opt-row opt-list-row");
    row.type = "button";
    const text = el("span", "opt-text");
    const how = el("span", "opt-note opt-mono", rule.match === "prefix" ? `${rule.pattern}…` : rule.pattern);
    if (rule.match === "regex") how.append(" · regular expression");
    text.append(el("span", "opt-label", rule.name), how);
    const count = el("span", "opt-count", "…");
    void fillCount(count, index);
    row.append(iconTile("stack"), text, count, el("span", "opt-chev", "›"));
    row.addEventListener("click", () => openForm(index));
    return row;
  };

  /**
   * Draws the stack rows, with the open form in place of the stack being
   * changed or after the rows for a new one.
   */
  const render = (): void => {
    const children: HTMLElement[] = [];
    rules.forEach((rule, i) => children.push(i === editingIndex && form ? form : stackRow(rule, i)));
    if (form && editingIndex === null) children.push(form);
    if (!children.length) {
      const empty = el("div", "opt-row");
      empty.append(el("span", "opt-note", "No stacks yet. A stack folds pages such as one repo's pull requests into a single row."));
      children.push(empty);
    }
    card.replaceChildren(...children);
    add.hidden = rules.length >= MAX_HISTORY_STACKS;
  };

  /**
   * Closes the stack form without saving.
   */
  const closeForm = (): void => {
    form = null;
    editingIndex = null;
    render();
  };

  /**
   * Opens the form for one stack, or for a new stack when given null: a
   * name, the start of the addresses it takes (or a regular expression),
   * and a preview of the recent pages it would gather.
   */
  const openForm = (index: number | null): void => {
    const draft: StackRule = index === null ? { name: "", pattern: "", match: "prefix" } : { ...rules[index] };
    editingIndex = index;
    const box = el("div", "opt-rule-form");
    const name = boxField("Name", draft.name, false);
    name.input.maxLength = MAX_STACK_NAME;
    name.input.placeholder = "Porter pull requests";
    const pattern = boxField("", draft.pattern, true);
    const fields = el("div", "opt-fields");
    fields.append(name.box, pattern.box);
    const preview = el("div");
    const error = el("p", "opt-error");
    const toggle = button("", () => {
      draft.match = draft.match === "prefix" ? "regex" : "prefix";
      syncMatch();
      schedule();
    }, "opt-link");
    let timer: ReturnType<typeof setTimeout> | undefined;

    /**
     * Shows the pattern field's label and example, and the link to the
     * other way of matching, for the current way.
     */
    const syncMatch = (): void => {
      pattern.caption.textContent = draft.match === "prefix" ? "Pages whose address starts with" : "Regular expression; a group in parentheses makes one stack per value";
      pattern.input.placeholder = draft.match === "prefix" ? STACK_EXAMPLE_PREFIX : STACK_EXAMPLE_PATTERN;
      toggle.textContent = draft.match === "prefix" ? "Use a regular expression instead" : "Use the start of an address instead";
    };

    /**
     * Redraws the preview of the pages the stack would gather.
     */
    const showPreview = async (): Promise<void> => {
      draft.pattern = pattern.input.value;
      if (!draft.pattern.trim()) {
        preview.replaceChildren();
        return;
      }
      const result = previewStack(draft, await loadRecentUrls());
      if (result.error) {
        preview.replaceChildren(el("p", "opt-step-note opt-bad", `Not valid: ${result.error}`));
        return;
      }
      if (!result.pages) {
        preview.replaceChildren(el("p", "opt-step-note", "No page from your last 30 days matches yet."));
        return;
      }
      const rest = result.pages - result.examples.length;
      const into = result.stacks > 1 ? `, in ${result.stacks} stacks` : "";
      const more = rest > 0 ? `and ${pages(rest)} more in your last 30 days${into}` : into ? `All in your last 30 days${into}` : "";
      preview.replaceChildren(matchList(result.examples, more));
    };

    /**
     * Redraws the preview shortly after the last change.
     */
    const schedule = (): void => {
      clearTimeout(timer);
      timer = setTimeout(() => void showPreview(), PREVIEW_DELAY_MS);
    };

    /**
     * Saves the stack from the form, refusing a missing or broken pattern.
     */
    const save = (): void => {
      draft.name = name.input.value.trim() || "Stack";
      draft.pattern = pattern.input.value.trim();
      if (!draft.pattern) {
        error.textContent = draft.match === "prefix" ? "Enter the start of the addresses to stack." : "Enter a regular expression.";
        return;
      }
      const [compiled] = compileStackRules([draft]);
      if (compiled.error) {
        error.textContent = `Not valid: ${compiled.error}`;
        return;
      }
      rules = index === null ? [...rules, draft] : rules.map((r, i) => (i === index ? draft : r));
      void saveSettings({ historyStacks: normalizeStackRules(rules) });
      closeForm();
    };

    pattern.input.addEventListener("input", schedule);
    box.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
        e.preventDefault();
        save();
      } else if (e.key === "Escape") {
        closeForm();
      }
    });
    const buttons: HTMLElement[] = [];
    if (index !== null) {
      buttons.push(button("Delete stack", () => {
        rules = rules.filter((_, i) => i !== index);
        void saveSettings({ historyStacks: normalizeStackRules(rules) });
        closeForm();
      }, "opt-button opt-danger"));
    }
    buttons.push(button("Cancel", closeForm), button(index === null ? "Add stack" : "Save", save, "opt-button opt-primary"));
    const left = el("span", "opt-note");
    left.append(toggle);
    box.append(el("div", "opt-step", index === null ? "New stack" : "Change stack"), fields, preview, error, formActions(left, buttons));
    syncMatch();
    form = box;
    render();
    void showPreview();
    (index === null ? name.input : pattern.input).focus();
  };

  add.addEventListener("click", () => openForm(null));
  render();

  return (next) => {
    if (JSON.stringify(next.historyStacks) === JSON.stringify(rules)) return;
    rules = next.historyStacks;
    if (form) return;
    render();
  };
}

/**
 * Turns what was pasted into the address field into a full address, adding
 * https:// to a bare one such as www.acme.test/page, or returns null when
 * it is not an address.
 */
function addressFrom(text: string): string | null {
  const value = text.trim();
  if (!value) return null;
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`).href;
  } catch {
    return null;
  }
}

/**
 * Wires the Hidden pages section: one row per filter, in words when it is
 * a plain address, with how many recent pages it hides and Remove; a form
 * that turns an address into a choice of how much to hide; and the text
 * area for editing every filter as text. Returns a hook the page calls
 * when settings change.
 */
function initExcludes(settings: Settings): (next: Settings) => void {
  const card = byId<HTMLElement>("history-excludes-list");
  const textCard = byId<HTMLElement>("history-excludes-text");
  const add = byId<HTMLButtonElement>("history-add-exclude");
  const modeLink = byId<HTMLButtonElement>("history-excludes-mode");
  const input = byId<HTMLTextAreaElement>("history-excludes");
  const status = byId<HTMLElement>("history-excludes-status");
  let excludes: string[] = settings.historyExcludes;
  let form: HTMLElement | null = null;
  let textMode = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /**
   * Saves a new list of filters.
   */
  const store = (next: string[]): void => {
    excludes = next;
    void saveSettings({ historyExcludes: next });
  };

  /**
   * Fills in how many recent pages a filter hides, or that it is not valid.
   */
  const fillCount = async (target: HTMLElement, pattern: string): Promise<void> => {
    const [line] = compileExcludes([pattern]);
    if (!line.regex) {
      target.textContent = "Not valid";
      target.classList.add("opt-bad");
      return;
    }
    const regex = line.regex;
    const n = (await loadRecentUrls()).filter((u) => regex.test(u)).length;
    target.textContent = `hides ${pages(n)}`;
  };

  /**
   * Builds one filter's row: what it hides, how many pages, and Remove.
   */
  const excludeRow = (pattern: string): HTMLElement => {
    const row = el("div", "opt-row opt-list-row");
    const text = el("span", "opt-text");
    const words = describeExclude(pattern);
    if (words) {
      text.append(el("span", "opt-label", words));
    } else {
      text.append(el("span", "opt-label opt-mono", pattern), el("span", "opt-note", "Regular expression"));
    }
    const count = el("span", "opt-count", "…");
    void fillCount(count, pattern);
    row.append(text, count, button("Remove", () => store(excludes.filter((p) => p !== pattern)), "opt-button opt-ghost"));
    return row;
  };

  /**
   * Draws the filter rows and the open form, or a note when nothing is
   * hidden.
   */
  const render = (): void => {
    const children: HTMLElement[] = excludes.map(excludeRow);
    if (form) children.push(form);
    if (!children.length) {
      const empty = el("div", "opt-row");
      empty.append(el("span", "opt-note", "Nothing is hidden. Every page in your history can show up."));
      children.push(empty);
    }
    card.replaceChildren(...children);
    add.hidden = textMode || excludes.length >= MAX_HISTORY_EXCLUDES;
  };

  /**
   * Closes the hide form without saving.
   */
  const closeForm = (): void => {
    form = null;
    render();
  };

  /**
   * Opens the hide form: paste an address, choose how much like it to hide
   * (its folder, site, domain, only it, or a regular expression), and see
   * how many recent pages each choice hides.
   */
  const openForm = (): void => {
    const box = el("div", "opt-rule-form");
    const address = boxField("An address you want gone", "", true);
    address.box.classList.add("opt-box-wide");
    address.input.placeholder = "https://www.acme.test/search?q=porter";
    const fields = el("div", "opt-fields");
    fields.append(address.box);
    const options = el("div", "opt-options");
    const custom = boxField("Regular expression; hides pages whose address contains a match", "", true);
    custom.box.classList.add("opt-box-wide");
    custom.input.placeholder = EXCLUDE_EXAMPLE;
    const customFields = el("div", "opt-fields");
    customFields.append(custom.box);
    const error = el("p", "opt-error");
    const hide = button("Hide pages", () => save(), "opt-button opt-primary");
    let chosen = "";
    let useCustom = false;
    let pickedCustom = false;
    let counts = new Map<string, number>();

    /**
     * Reads the pattern of the current choice, or the custom field.
     */
    const pattern = (): string => (useCustom ? custom.input.value.trim() : chosen);

    /**
     * Shows how many pages the chosen pattern hides on the Hide button.
     */
    const syncButton = (): void => {
      const n = useCustom ? undefined : counts.get(chosen);
      hide.textContent = n === undefined ? "Hide pages" : `Hide ${pages(n)}`;
    };

    /**
     * Builds one choice: a radio button, its label and, once known, how
     * many recent pages it hides.
     */
    const option = (label: string, value: string, isCustom: boolean): HTMLElement => {
      const row = el("label", "opt-option");
      const radio = el("input");
      radio.type = "radio";
      radio.name = "hide-choice";
      radio.checked = isCustom ? useCustom : !useCustom && value === chosen;
      radio.addEventListener("change", () => {
        if (isCustom) {
          if (!custom.input.value) custom.input.value = chosen;
          useCustom = true;
          pickedCustom = true;
        } else {
          useCustom = false;
          pickedCustom = false;
          chosen = value;
        }
        customFields.hidden = !useCustom;
        error.textContent = "";
        syncButton();
        if (useCustom) custom.input.focus();
      });
      row.append(radio, el("span", undefined, label));
      if (!isCustom) {
        const count = el("span", "opt-count", counts.has(value) ? `hides ${counts.get(value)}` : "");
        row.append(count);
      }
      return row;
    };

    /**
     * Rebuilds the choices for the pasted address and counts what each
     * hides in the last 30 days.
     */
    const showChoices = async (): Promise<void> => {
      const url = addressFrom(address.input.value);
      const choices = url ? hideChoices(url, excludePatternFor(url)) : [];
      if (!choices.some((c) => c.pattern === chosen)) chosen = choices[0]?.pattern ?? "";
      useCustom = pickedCustom || !chosen;
      const urls = choices.length ? await loadRecentUrls() : [];
      counts = new Map(
        choices.map((c) => {
          const [line] = compileExcludes([c.pattern]);
          const regex = line.regex;
          return [c.pattern, regex ? urls.filter((u) => regex.test(u)).length : 0];
        }),
      );
      options.replaceChildren(...choices.map((c) => option(c.label, c.pattern, false)), option(choices.length ? "A regular expression…" : "A regular expression", "", true));
      customFields.hidden = !useCustom;
      syncButton();
    };

    /**
     * Adds the chosen filter, refusing an empty or broken one or one that
     * is already in the list.
     */
    const save = (): void => {
      const value = pattern();
      if (!value) {
        error.textContent = "Paste an address, or write a regular expression.";
        return;
      }
      const [line] = compileExcludes([value]);
      if (!line.regex) {
        error.textContent = `Not valid: ${line.error}`;
        return;
      }
      if (excludes.includes(value)) {
        error.textContent = "Those pages are already hidden.";
        return;
      }
      store([...excludes, value]);
      closeForm();
    };

    let wait: ReturnType<typeof setTimeout> | undefined;
    address.input.addEventListener("input", () => {
      clearTimeout(wait);
      wait = setTimeout(() => void showChoices(), PREVIEW_DELAY_MS);
    });
    box.addEventListener("keydown", (e) => {
      if (isSaveChord(e)) {
        e.preventDefault();
        save();
      } else if (e.key === "Escape") {
        closeForm();
      }
    });
    box.append(
      el("div", "opt-step", "Hide pages like"),
      fields,
      options,
      customFields,
      error,
      formActions(el("span", "opt-note", `${SAVE_KEY} hides`), [button("Cancel", closeForm), hide]),
    );
    form = box;
    render();
    void showChoices();
    address.input.focus();
  };

  /**
   * Lists every filter under the text area: valid ones with how many recent
   * pages they hide, invalid ones with the browser's error message.
   */
  const renderStatus = async (text: string): Promise<void> => {
    const lines = compileExcludes(splitExcludes(text));
    const urls = lines.some((l) => l.regex) ? await loadRecentUrls() : [];
    status.replaceChildren(
      ...lines.map((l) => {
        const item = el("li");
        item.append(el("code", undefined, l.source));
        if (l.regex) {
          const regex = l.regex;
          item.append(el("span", "opt-good", `hides ${pages(urls.filter((u) => regex.test(u)).length)}`));
        } else {
          item.append(el("span", "opt-bad", `Not valid: ${l.error}`));
        }
        return item;
      }),
    );
  };

  /**
   * Switches between the list of filters and the text area with one
   * filter per line, saving the text right away when leaving it.
   */
  const setTextMode = (on: boolean): void => {
    if (!on && textMode) {
      clearTimeout(timer);
      store(splitExcludes(input.value));
    }
    textMode = on;
    form = null;
    card.hidden = on;
    textCard.hidden = !on;
    modeLink.textContent = on ? "Show as a list" : "Edit all as text";
    if (on) {
      input.value = excludes.join("\n");
      void renderStatus(input.value);
      input.focus();
    }
    render();
  };

  input.placeholder = EXCLUDE_EXAMPLE;
  input.addEventListener("input", () => {
    void renderStatus(input.value);
    clearTimeout(timer);
    timer = setTimeout(() => store(splitExcludes(input.value)), SAVE_DELAY_MS);
  });
  add.addEventListener("click", openForm);
  modeLink.addEventListener("click", () => setTextMode(!textMode));
  render();

  return (next) => {
    if (JSON.stringify(next.historyExcludes) === JSON.stringify(excludes)) return;
    excludes = next.historyExcludes;
    if (textMode) {
      if (document.activeElement === input) return;
      input.value = excludes.join("\n");
      void renderStatus(input.value);
      return;
    }
    if (!form) render();
  };
}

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

