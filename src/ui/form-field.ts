import { el } from "../shared/dom";

export interface TextField {
  row: HTMLLabelElement;
  input: HTMLInputElement;
}

/**
 * Builds a full-width form field: a filled box with its label in small
 * capitals at the top and the text input under it. Clicking anywhere in the
 * box focuses the input; mono sets the input in a monospace font for
 * addresses and patterns.
 */
export function textField(label: string, value: string, placeholder = "", mono = false): TextField {
  const row = el("label", "bp-box");
  const input = el("input", mono ? "bp-box-input bp-box-mono" : "bp-box-input");
  input.type = "text";
  input.spellcheck = false;
  input.autocomplete = "off";
  input.value = value;
  input.placeholder = placeholder;
  row.append(el("span", "bp-box-label", label), input);
  return { row, input };
}

/**
 * Builds a filled box with a label at the top around another control, such
 * as the Match choices, so it lines up with the text fields.
 */
export function boxField(label: string, control: HTMLElement): HTMLDivElement {
  const row = el("div", "bp-box");
  row.append(el("span", "bp-box-label", label), control);
  return row;
}

export interface PickOption {
  id: string;
  title: string;
  detail?: string;
  note?: string;
  newFolder?: boolean;
  enterLabel?: string;
}

export interface PickExtra {
  option: PickOption;
  first: boolean;
}

export interface PickRequest {
  placeholder: string;
  tag: string;
  enterLabel: string;
  options: PickOption[];
  selectedId?: string;
  extra?(text: string): PickExtra | null;
  onChosen(id: string | null): void;
}
