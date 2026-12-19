import { quantity } from "../shared/text";
import { IS_MAC, MOD_LABEL, SAVE_KEY } from "../shared/platform";
import { OPEN_MODE_LABELS, resolveOpenMode } from "../shared/settings";
import type { OpenMode, ResultItem } from "../shared/types";

export type ViewKind = "results" | "commands" | "actions" | "prompt" | "confirm" | "form" | "pick";

export type Hint = [string, string];

export const ALT_LABEL = IS_MAC ? "⌥" : "Alt+";

export const HINTS: Record<ViewKind, Hint[]> = {
  results: [],
  commands: [
    ["↵", "Select"],
    ["tab", "Complete"],
    ["esc", "Back"],
  ],
  actions: [
    ["↵", "Run"],
    ["esc", "Back"],
  ],
  prompt: [
    ["↵", "Save"],
    ["esc", "Back"],
  ],
  confirm: [
    ["↵", "Confirm"],
    ["esc", "Cancel"],
  ],
  form: [
    ["tab / ↵", "Next field"],
    [SAVE_KEY, "Save"],
    ["esc", "Back"],
  ],
  pick: [
    ["↑↓", "Move"],
    ["↵", "Choose"],
    ["esc", "Back to the form"],
  ],
};

export const STACK_FORM_HINTS: Hint[] = [
  ["tab / ↵", "Next field"],
  ["←→", "Match"],
  [SAVE_KEY, "Create stack"],
  ["esc", "Back"],
];

/**
 * Builds the results view's key hints, labelling ↵, ⌘↵ and ⇧↵ with where
 * they open under the current setting.
 */
export function resultHints(base: OpenMode, actionsKey = `${MOD_LABEL}K`): Hint[] {
  /**
   * Names where a given open mode opens a result, for the hint text.
   */
  const label = (m: OpenMode): string => OPEN_MODE_LABELS[m];
  return [
    ["↵", label(base)],
    [`${MOD_LABEL}↵`, label(resolveOpenMode(base, { primary: true, shift: false }))],
    ["⇧↵", label(resolveOpenMode(base, { primary: false, shift: true }))],
    [actionsKey, "Actions"],
    ["esc", "Close"],
  ];
}

/**
 * Names the kind of the selected result for the footer hints: "picked:N"
 * while N pages are picked, an action row, a folded or an open history
 * stack, a bookmark folder, a bookmark whose folder ⌥→ goes to ("goto"),
 * or "" for an ordinary result. Pass the selected result and the
 * picked count only while the results view shows; the palette redraws the
 * hints when this changes.
 */
export function rowKind(item: ResultItem | undefined, picked: number, isOpen: (item: ResultItem) => boolean): string {
  if (picked > 0) return `picked:${picked}`;
  if (item?.actionId) return "action";
  if (item?.stack) return isOpen(item) ? "stack-open" : "stack";
  if (item?.folder) return "folder";
  if (item?.folderId) return "goto";
  return "";
}

export interface HintContext {
  kind: ViewKind;
  confirmHint: string;
  sheet: boolean;
  keysBack: boolean;
  picked: number;
  row: string;
  enterLabel?: string;
  openMode: OpenMode;
  actionsKey: string;
  formHints?: Hint[];
  stackForm: boolean;
  folderUp?: string;
  typed?: boolean;
}

/**
 * Names the last results hint: inside a bookmark folder (folderUp names
 * the level above), esc clears what was typed, or with nothing typed ⌫
 * goes up; anywhere else esc closes.
 */
function leaveHint(ctx: HintContext): Hint {
  if (ctx.folderUp === undefined) return ["esc", "Close"];
  return ctx.typed ? ["esc", "Clear"] : ["⌫", `Up to ${ctx.folderUp}`];
}

/**
 * Picks the results view's hints: scroll and esc on the /keys sheet; open,
 * actions, pick more and clear while pages are picked; only ↵ and esc on
 * an action row (it opens a form and has no actions); expand or fold on a
 * history stack; open on a bookmark folder; the source's own ↵ action
 * (such as /tabs switching to a tab) when it has one; otherwise the
 * open-mode keys, with ⌥→ for a bookmark whose folder it goes to. Inside
 * a bookmark folder the last hint says how to clear or go up (leaveHint).
 */
function resultsHints(ctx: HintContext): Hint[] {
  if (ctx.sheet) return [["↑↓", "Scroll"], ["esc", ctx.keysBack ? "Back" : "Close"]];
  if (ctx.picked > 0) return [["↵", `Open ${ctx.picked}`], [ctx.actionsKey, `Actions for ${quantity(ctx.picked, "page")}`], ["⇧↑↓", "Pick more"], ["esc", "Clear selection"]];
  if (ctx.row === "action") return [["↵", "Open"], ["esc", "Close"]];
  if (ctx.row === "stack") return [["↵", "Expand stack"], [`${ALT_LABEL}→`, "Open all"], ["esc", "Close"]];
  if (ctx.row === "stack-open") return [["↵", "Fold stack"], [`${ALT_LABEL}←`, "Fold all"], ["esc", "Close"]];
  if (ctx.row === "folder") return [["↵ / →", "Open folder"], leaveHint(ctx)];
  if (ctx.enterLabel) return [["↵", ctx.enterLabel], [ctx.actionsKey, "Actions"], ["esc", "Close"]];
  const open = resultHints(ctx.openMode, ctx.actionsKey).slice(0, -1);
  const goTo: Hint[] = ctx.row === "goto" ? [[`${ALT_LABEL}→`, "Go to its folder"]] : [];
  return [...open, ...goTo, leaveHint(ctx)];
}

/**
 * Lists the footer's key hints for a view. Results follow resultsHints; a
 * confirm step and a pick list name what ↵ does with confirmHint; a form
 * shows the hints it gives itself, or the stack form's, or the default
 * form hints; every other view has fixed hints.
 */
export function hintsFor(ctx: HintContext): Hint[] {
  if (ctx.kind === "results") return resultsHints(ctx);
  if (ctx.kind === "confirm") return [["↵", ctx.confirmHint], ...HINTS.confirm.slice(1)];
  if (ctx.kind === "pick") return [HINTS.pick[0], ["↵", ctx.confirmHint], HINTS.pick[2]];
  if (ctx.kind === "form" && ctx.formHints) return ctx.formHints;
  if (ctx.kind === "form" && ctx.stackForm) return STACK_FORM_HINTS;
  return HINTS[ctx.kind];
}
