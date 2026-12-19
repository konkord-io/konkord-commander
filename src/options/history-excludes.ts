import { quantity } from "../shared/text";
import { isSaveChord, SAVE_KEY } from "../shared/platform";
import { el } from "../shared/dom";
import {
  compileExcludes,
  describeExclude,
  EXCLUDE_EXAMPLE,
  excludePatternFor,
  MAX_HISTORY_EXCLUDES,
  splitExcludes,
  hideChoices,
} from "../shared/history-filters";
import { saveSettings, type Settings } from "../shared/settings";
import { button, byId } from "./dom";
import { boxField, formActions, loadRecentUrls, PREVIEW_DELAY_MS } from "./history-form";

const SAVE_DELAY_MS = 500;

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
export function initExcludes(settings: Settings): (next: Settings) => void {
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
    target.textContent = `hides ${quantity(n, "page")}`;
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
    row.append(text, count, button(
        "Remove",
        () => {
          store(excludes.filter((p) => p !== pattern));
          render();
        },
        "opt-button opt-ghost",
      ));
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
      hide.textContent = n === undefined ? "Hide pages" : `Hide ${quantity(n, "page")}`;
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
          item.append(el("span", "opt-good", `hides ${quantity(urls.filter((u) => regex.test(u)).length, "page")}`));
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
