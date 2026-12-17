import { el } from "../shared/dom";
import type { StackMatch, StackRule } from "../shared/history-stacks";
import type { StackFormSpec } from "../shared/types";

export interface StackFormHandle {
  element: HTMLElement;
  focus(): void;
  value(): StackRule;
}

interface StackFormCallbacks {
  onSubmit(): void;
  onBack(): void;
}

const MATCH_LABELS: Record<StackMatch, string> = { prefix: "Start of URL", regex: "Regular expression" };

const MATCH_NOTES: Record<StackMatch, string> = {
  prefix: "Pages whose address begins with this, ignoring http(s):// and www. Shorten it to gather more pages.",
  regex: "Matches anywhere in the address, ignoring case. A group in ( ) makes one stack per value.",
};

/**
 * Builds one labelled text field of the form.
 */
function field(label: string, value: string, placeholder: string): { row: HTMLLabelElement; input: HTMLInputElement } {
  const row = el("label", "bp-field");
  const input = el("input", "bp-field-input");
  input.type = "text";
  input.spellcheck = false;
  input.autocomplete = "off";
  input.value = value;
  input.placeholder = placeholder;
  row.append(el("span", "bp-field-label", label), input);
  return { row, input };
}

/**
 * Builds the form for creating a /history stack inside the palette: Name,
 * Match (Start of URL or Regular expression, switched with ← and → or a
 * click) and Pattern, with a note under the pattern explaining the chosen
 * match. Tab moves between fields, ↵ saves from any field and esc goes back.
 */
export function createStackForm(spec: StackFormSpec, callbacks: StackFormCallbacks): StackFormHandle {
  const form = el("div", "bp-form");
  const name = field("Name", spec.name, "Stack name");
  const matchRow = el("div", "bp-field");
  const choices = el("div", "bp-choices");
  choices.setAttribute("role", "radiogroup");
  choices.setAttribute("aria-label", "Match");
  choices.tabIndex = 0;
  matchRow.append(el("span", "bp-field-label", "Match"), choices);
  const pattern = field("Pattern", spec.pattern, "");
  pattern.input.classList.add("bp-field-mono");
  const note = el("div", "bp-field-note");
  form.append(name.row, matchRow, pattern.row, note);

  let match: StackMatch = spec.match;

  /**
   * Draws the two match choices with the chosen one marked, and the note
   * and example that go with it.
   */
  const renderMatch = (): void => {
    choices.replaceChildren(
      ...(Object.keys(MATCH_LABELS) as StackMatch[]).map((m) => {
        const chip = el("span", "bp-choice", MATCH_LABELS[m]);
        chip.setAttribute("role", "radio");
        chip.setAttribute("aria-checked", String(m === match));
        chip.dataset.match = m;
        return chip;
      }),
    );
    note.textContent = MATCH_NOTES[match];
    pattern.input.placeholder = match === "prefix" ? "github.com/acme/porter/pull/" : "github\\.com/([^/]+/[^/]+)/pull/";
  };

  choices.addEventListener("mousedown", (e) => e.preventDefault());
  choices.addEventListener("click", (e) => {
    const chip = (e.target as HTMLElement).closest<HTMLElement>(".bp-choice");
    if (!chip?.dataset.match) return;
    match = chip.dataset.match as StackMatch;
    renderMatch();
    choices.focus();
  });
  form.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      callbacks.onSubmit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      callbacks.onBack();
    } else if (e.target === choices && (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === " ")) {
      e.preventDefault();
      match = match === "prefix" ? "regex" : "prefix";
      renderMatch();
    }
  });
  renderMatch();

  return {
    element: form,
    /**
     * Puts the caret at the end of the pattern, ready to shorten the URL to
     * the part every page of the stack shares.
     */
    focus() {
      pattern.input.focus({ preventScroll: true });
      const end = pattern.input.value.length;
      pattern.input.setSelectionRange(end, end);
    },
    /**
     * Reads what the form holds now: name, match and pattern.
     */
    value() {
      return { name: name.input.value, pattern: pattern.input.value, match };
    },
  };
}
