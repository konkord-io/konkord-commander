import { el } from "../shared/dom";
import { isSaveChord, SAVE_KEY } from "../shared/platform";
import { textField } from "./form-field";
import type { ExcludeFormSpec } from "../shared/types";
import { excludeMatch, hideChoices, reachesBeyondDomain } from "../shared/history-filters";

export type Hints = [string, string][];

export interface ExcludeFormHandle {
  element: HTMLElement;
  focus(): void;
  value(): { pattern: string };
  hints(): Hints;
}

interface ExcludeFormCallbacks {
  onSubmit(): void;
  onBack(): void;
  onHintsChange(): void;
}

const FORM_HINTS: Hints = [
  ["↑↓", "Choose"],
  [SAVE_KEY, "Hide pages"],
  ["esc", "Back"],
];

const CUSTOM_HINT = "A regular expression; pages whose address contains a match are hidden. Ignores case.";

/**
 * Builds the form for hiding pages like one from /history. The page's URL
 * sits at the top with the part that will be hidden in green, or in orange
 * when it reaches other sites. Below it one "Hide" list: the page's paths,
 * its site, its domain, only this page, and Custom pattern, which opens a
 * regex field (filled from the choice before it) with a hint and any
 * warning or error under it. ↑↓ chooses, ⌘↵ hides (↵ alone does not);
 * when a warning shows, ⌘↵ first asks "Are you sure this is a good idea?" with No (the default) and
 * Yes, and No or esc returns to the form as it was. esc in the form goes
 * back.
 */
export function createExcludeForm(spec: ExcludeFormSpec, callbacks: ExcludeFormCallbacks): ExcludeFormHandle {
  const choices = hideChoices(spec.url, spec.pattern);
  const customIndex = choices.length;
  let selected = 0;
  let confirming = false;
  let yes = false;
  let edited = false;

  const form = el("div", "bp-hide");
  form.tabIndex = -1;
  const url = el("div", "bp-hide-url");
  const page = el("div", "bp-hide-page");
  page.append(url);

  const body = el("div", "bp-hide-body");
  const options = el("div", "bp-hide-options");
  options.setAttribute("role", "radiogroup");
  options.setAttribute("aria-label", "Hide");
  const labels = [...choices.map((c) => c.label), "Custom pattern"];
  const rows = labels.map((label, i) => {
    const row = el("div", "bp-hide-option");
    row.setAttribute("role", "radio");
    row.append(el("span", "bp-hide-dot"), el("span", "", label));
    row.addEventListener("mousedown", (e) => e.preventDefault());
    row.addEventListener("click", () => choose(i));
    options.append(row);
    return row;
  });

  const custom = el("div", "bp-hide-custom");
  const { row: patternRow, input } = textField("Pattern", "", "", true);
  const callout = el("div", "bp-callout");
  custom.append(patternRow, el("div", "bp-hide-hint", CUSTOM_HINT), callout);
  body.append(el("div", "bp-hide-label", "Hide"), options, custom);

  const ask = el("div", "bp-hide-confirm");
  const askWarning = el("div", "bp-callout bp-callout-warn");
  const noButton = el("button", "bp-hide-button", "No, go back");
  const yesButton = el("button", "bp-hide-button bp-hide-yes", "Yes, hide them");
  noButton.type = "button";
  yesButton.type = "button";
  const buttons = el("div", "bp-hide-buttons");
  buttons.append(noButton, yesButton);
  ask.append(askWarning, el("p", "bp-hide-question", "Are you sure this is a good idea?"), buttons);
  ask.hidden = true;
  form.append(page, body, ask);

  /**
   * Reads the pattern of the current choice, or the custom field.
   */
  const pattern = (): string => (selected === customIndex ? input.value.trim() : choices[selected].pattern);

  /**
   * Shows a warning or an error in the callout under the custom field, or
   * hides it when text is empty.
   */
  const setCallout = (text: string, kind: "warn" | "bad" | "" = ""): void => {
    callout.textContent = text;
    callout.className = kind ? `bp-callout bp-callout-${kind}` : "bp-callout";
    callout.hidden = !text;
  };

  /**
   * Redraws the choices and the URL: the part the pattern covers in green,
   * or in orange when it reaches beyond the page's domain; the whole URL in
   * orange when the pattern does not match it. Warnings and errors go in
   * the callout under the custom field, the one choice that can cause them.
   */
  const render = (): void => {
    rows.forEach((row, i) => {
      row.classList.toggle("bp-on", i === selected);
      row.setAttribute("aria-checked", String(i === selected));
    });
    custom.hidden = selected !== customIndex;
    setCallout("");
    url.textContent = "";
    url.classList.remove("bp-hide-miss");
    const current = pattern();
    const found = current ? excludeMatch(current, spec.url) : null;
    if (found && "error" in found) {
      url.textContent = spec.url;
      setCallout(`Not a valid regular expression: ${found.error}`, "bad");
      return;
    }
    if (!found || found.end === found.start) {
      url.textContent = spec.url;
      if (current) {
        url.classList.add("bp-hide-miss");
        setCallout("Does not match this page, so it would hide other pages but not this one.", "warn");
      }
      return;
    }
    const hit = el("mark", "bp-hide-hit", spec.url.slice(found.start, found.end));
    url.append(spec.url.slice(0, found.start), hit, spec.url.slice(found.end));
    const domain = reachesBeyondDomain(spec.url, found);
    if (domain) {
      hit.classList.add("bp-hide-wide");
      setCallout(`Goes far wider than ${domain}: hides every matching page on any site.`, "warn");
    }
  };

  /**
   * Selects a choice. Custom pattern starts from the pattern of the choice
   * it was reached from, until the field has been edited, and takes focus.
   */
  const choose = (index: number): void => {
    const from = selected;
    selected = (index + rows.length) % rows.length;
    if (selected === customIndex) {
      if (!edited && from !== customIndex) input.value = choices[from].pattern;
      input.focus({ preventScroll: true });
    } else {
      form.focus({ preventScroll: true });
    }
    render();
  };

  /**
   * Shows which answer is selected in the are-you-sure step.
   */
  const markAnswer = (): void => {
    noButton.classList.toggle("bp-on", !yes);
    yesButton.classList.toggle("bp-on", yes);
  };

  /**
   * Switches between the form and the are-you-sure step, with No selected
   * when the question opens.
   */
  const setConfirming = (on: boolean): void => {
    confirming = on;
    yes = false;
    markAnswer();
    body.hidden = on;
    ask.hidden = !on;
    if (!on && selected === customIndex) input.focus({ preventScroll: true });
    else form.focus({ preventScroll: true });
    callbacks.onHintsChange();
  };

  /**
   * Hides the pages: straight away when nothing warns, after asking when a
   * warning shows, and not at all for a pattern that is empty or not valid.
   */
  const submit = (): void => {
    if (!pattern() || callout.classList.contains("bp-callout-bad")) return;
    if (callout.classList.contains("bp-callout-warn")) {
      askWarning.textContent = callout.textContent;
      setConfirming(true);
      return;
    }
    callbacks.onSubmit();
  };

  input.addEventListener("input", () => {
    edited = true;
    render();
  });
  for (const button of [noButton, yesButton]) button.addEventListener("mousedown", (e) => e.preventDefault());
  noButton.addEventListener("click", () => setConfirming(false));
  yesButton.addEventListener("click", () => callbacks.onSubmit());
  form.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (confirming) {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Tab") {
        e.preventDefault();
        yes = !yes;
        markAnswer();
        callbacks.onHintsChange();
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (yes) callbacks.onSubmit();
        else setConfirming(false);
      } else if (e.key === "Escape") {
        e.preventDefault();
        setConfirming(false);
      }
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      choose(selected + (e.key === "ArrowDown" ? 1 : -1));
    } else if (isSaveChord(e)) {
      e.preventDefault();
      submit();
    } else if (e.key === "Enter") {
      e.preventDefault();
    } else if (e.key === "Escape") {
      e.preventDefault();
      callbacks.onBack();
    }
  });
  render();

  return {
    element: form,
    /**
     * Focuses the form so ↑↓ and ↵ work without clicking first.
     */
    focus() {
      form.focus({ preventScroll: true });
    },
    /**
     * Reads the pattern to hide: the chosen one, or the custom field.
     */
    value() {
      return { pattern: pattern() };
    },
    /**
     * Gives the footer hints for the step showing: choosing in the form, or
     * answering the are-you-sure question.
     */
    hints() {
      return confirming ? [["←→", "Choose"], ["↵", yes ? "Yes, hide them" : "No, go back"], ["esc", "Back to the form"]] : FORM_HINTS;
    },
  };
}
