import { quantity } from "../shared/text";
import { el } from "../shared/dom";
import {
  compileStackRules,
  MAX_HISTORY_STACKS,
  MAX_STACK_NAME,
  normalizeStackRules,
  previewStack,
  STACK_EXAMPLE_PATTERN,
  STACK_EXAMPLE_PREFIX,
  stackOf,
  type StackRule,
} from "../shared/history-stacks";
import { saveSettings, type Settings } from "../shared/settings";
import { button, byId } from "./dom";
import { iconTile } from "./icons";
import { boxField, formActions, loadRecentUrls, matchList, PREVIEW_DELAY_MS } from "./history-form";

/**
 * Wires the Stacks section: one row per stack with what it gathers from
 * recent history, and a form for adding or changing a stack that previews
 * the pages it would take. Returns a hook the page calls when settings
 * change.
 */
export function initStacks(settings: Settings): (next: Settings) => void {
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
    target.textContent = keys.size > 1 ? `${quantity(n, "page")} · ${keys.size} stacks` : quantity(n, "page");
  };

  /**
   * Builds one stack's row, which opens the form for changing it. The row
   * carries its place in the list, so the palette's Edit this stack can
   * point the page at it (options.html#history/stack-N).
   */
  const stackRow = (rule: StackRule, index: number): HTMLElement => {
    const row = el("button", "opt-row opt-list-row");
    row.type = "button";
    row.dataset.stackIndex = String(index);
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
      const more = rest > 0 ? `and ${quantity(rest, "page")} more in your last 30 days${into}` : into ? `All in your last 30 days${into}` : "";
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
