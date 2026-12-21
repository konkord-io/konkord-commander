import { quantity } from "../shared/text";
import { IS_MAC, MOD_LABEL, SAVE_KEY } from "../shared/platform";
import { OPEN_MODE_LABELS, resolveOpenMode } from "../shared/settings";
import type { FolderKeys, OpenMode, ResultItem } from "../shared/types";

export type ViewKind = "results" | "commands" | "actions" | "prompt" | "form" | "pick";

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
 * while N pages are picked, an action row (with what ↵ does on it), a
 * folded or an open history stack, a folded or an open stack whose ↵
 * opens its own row (such as a favorite page open in several tabs), a
 * list such as Favorites, a folder, a
 * folder row with its own keys (such as a GitHub org, "folder:" and its
 * key labels), a row whose folder ⌥→ goes to ("goto"), a row with nothing
 * to open, "none" when no row is selected (such as while a folder
 * entered is loading), or "" for an ordinary result. Pass the selected
 * result and the picked count only while the results view shows; the
 * palette redraws the hints when this changes.
 */
export function rowKind(item: ResultItem | undefined, picked: number, isOpen: (item: ResultItem) => boolean): string {
  if (picked > 0) return `picked:${picked}`;
  if (!item) return "none";
  if (item?.actionId) return `action:${item.enterLabel ?? ""}`;
  if (item?.stack?.opens) return isOpen(item) ? "opens-stack-open" : "opens-stack";
  if (item?.stack) return isOpen(item) ? "stack-open" : "stack";
  if (item?.list) return "list";
  if (item?.folder && item.folderKeys) return `folder:${[item.folderKeys.enterLabel, item.folderKeys.openLabel, item.folderKeys.actionsLabel].join("|")}`;
  if (item?.folder) return "folder";
  if (item?.noOpen) return "no-open";
  if (item?.folderId) return "goto";
  return "";
}

export interface HintContext {
  kind: ViewKind;
  confirmHint: string;
  sheet: boolean;
  keysBack: boolean;
  picked: number;
  pickNoun?: string;
  picksToActions?: boolean;
  pickBack?: string;
  row: string;
  enterLabel?: string;
  noActions?: boolean;
  openMode: OpenMode;
  actionsKey: string;
  formHints?: Hint[];
  stackForm: boolean;
  folderUp?: string;
  folderTop?: string;
  folderKeys?: FolderKeys;
  typed?: boolean;
  reorder?: boolean;
}

export type EscStep = "picks" | "back" | "text" | "folder" | "close";

export interface EscContext {
  picked: number;
  sheetBack: boolean;
  typed: boolean;
  inFolder: boolean;
}

/**
 * Tells what esc does next in the results view, in the one order every
 * source follows: clear the picked rows, go back from the /keys sheet to
 * what it was opened from, clear what was typed after the command, leave
 * the entered folders for the top level, and last close the palette.
 */
export function escStep(ctx: EscContext): EscStep {
  if (ctx.picked > 0) return "picks";
  if (ctx.sheetBack) return "back";
  if (ctx.typed) return "text";
  if (ctx.inFolder) return "folder";
  return "close";
}

/**
 * Builds the results view's last hints from escStep, so the footer always
 * names what esc does next: "Clear" with text typed, "Up to …" (the top
 * level, folderTop) inside a folder, and "Close" otherwise. Inside a
 * folder with nothing typed, ⌫ goes up one level: one level down it goes
 * to the same place as esc, so the two share a hint; deeper down ⌫ gets
 * its own hint naming the folder above (folderUp).
 */
function leaveHints(ctx: HintContext): Hint[] {
  const inFolder = ctx.folderUp !== undefined;
  const step = escStep({ picked: 0, sheetBack: false, typed: !!ctx.typed, inFolder });
  if (step === "text") return [["esc", "Clear"]];
  if (step !== "folder") return [["esc", "Close"]];
  const top = ctx.folderTop ?? ctx.folderUp ?? "";
  if (ctx.folderUp === top) return [["⌫ / esc", `Up to ${top}`]];
  return [["⌫", `Up to ${ctx.folderUp}`], ["esc", `Up to ${top}`]];
}

/**
 * Gives the actions hint for the selected row, or nothing when the row
 * has no ⌘K actions (noActions), such as a /settings or /about row.
 */
function actionsHint(ctx: HintContext): Hint[] {
  return ctx.noActions ? [] : [[ctx.actionsKey, "Actions"]];
}

/**
 * Gives the hint for moving the selected row in your order (⌥↑ ⌥↓) while
 * All favorites shows with nothing typed, or nothing elsewhere.
 */
function moveHint(ctx: HintContext): Hint[] {
  return ctx.reorder && !ctx.typed ? [[`${ALT_LABEL}↑ ${ALT_LABEL}↓`, "Move"]] : [];
}

/**
 * Gives the hints of a folder row: ↵ / → with what entering it does
 * ("Open folder", or the row's own label such as "Show repos"), then ⌘↵
 * and ⌘K with the row's own labels when it can be opened itself and has
 * actions, such as a GitHub org ("Open on GitHub", "More pages"), or the
 * plain ⌘K Actions hint on a folder with actions, such as a bookmark folder.
 */
function folderHints(ctx: HintContext): Hint[] {
  const keys = ctx.folderKeys;
  const hints: Hint[] = [["↵ / →", keys?.enterLabel ?? "Open folder"]];
  if (keys?.openLabel) hints.push([`${MOD_LABEL}↵`, keys.openLabel]);
  if (keys?.actionsLabel) hints.push([ctx.actionsKey, keys.actionsLabel]);
  else hints.push(...actionsHint(ctx));
  return hints;
}

/**
 * Gives the hints while rows are picked: ↵ opens them all and ⌘K shows
 * their actions; in a source whose ↵ does something of its own (such as
 * /tabs switching to a tab, picksToActions), ↵ shows the actions too, so
 * the two share one hint. The count names what is picked with pickNoun
 * ("3 pages", "3 tabs"). Then pick more and clear the selection.
 */
function pickedHints(ctx: HintContext): Hint[] {
  const what = `Actions for ${quantity(ctx.picked, ctx.pickNoun ?? "page")}`;
  const act: Hint[] = ctx.picksToActions ? [[`↵ / ${ctx.actionsKey}`, what]] : [["↵", `Open ${ctx.picked}`], [ctx.actionsKey, what]];
  return [...act, ["⇧↑↓ / ⇧→", "Pick more"], ["esc", "Clear selection"]];
}

/**
 * Picks the results view's hints: scroll and esc on the /keys sheet (esc
 * goes back, clears or closes); only what esc does when no row is
 * selected; the picked rows' hints while rows are picked (see
 * pickedHints); only ↵ and esc on an action row, with what ↵ does on
 * it (such as opening the bookmark form, or running a custom source's
 * action); expand or fold, and the actions, on a history stack or tab
 * group; open (with the source's own ↵ label) and → or ← to show or hide
 * the rows, on a stack whose ↵ opens its own row; open on a list such as Favorites; open and the actions on a
 * folder (see folderHints); only the actions on a row with nothing to
 * open; the source's own ↵ action (such as /tabs switching to a tab, or
 * /settings opening the settings) when it has one; otherwise the
 * open-mode keys, with ⌥→ for a row whose folder it goes to. The ⌘K hint
 * shows only on rows that have actions, ⌥↑ ⌥↓ only where rows can be
 * moved, and the last hints always say what esc does next (leaveHints).
 */
function resultsHints(ctx: HintContext): Hint[] {
  if (ctx.sheet) return [["↑↓", "Scroll"], ["esc", ctx.keysBack ? "Back" : ctx.typed ? "Clear" : "Close"]];
  if (ctx.picked > 0) return pickedHints(ctx);
  const leave = [...moveHint(ctx), ...leaveHints(ctx)];
  if (ctx.row === "none") return leave;
  if (ctx.row.startsWith("action:")) return [["↵", ctx.row.slice(7) || "Open"], ...leave];
  if (ctx.row === "stack") return [["↵", "Expand stack"], [`${ALT_LABEL}→`, "Open all"], ...actionsHint(ctx), ...leave];
  if (ctx.row === "stack-open") return [["↵", "Fold stack"], [`${ALT_LABEL}←`, "Fold all"], ...actionsHint(ctx), ...leave];
  if (ctx.row === "opens-stack") return [["↵", ctx.enterLabel ?? "Open"], ["→", "Show all"], ...actionsHint(ctx), ...leave];
  if (ctx.row === "opens-stack-open") return [["↵", ctx.enterLabel ?? "Open"], ["←", "Hide all"], ...actionsHint(ctx), ...leave];
  if (ctx.row === "list") return [["↵ / →", "Open"], ...leave];
  if (ctx.row === "folder" || ctx.row.startsWith("folder:")) return [...folderHints(ctx), ...leave];
  if (ctx.row === "no-open") return [...actionsHint(ctx), ...leave];
  if (ctx.enterLabel) return [["↵", ctx.enterLabel], ...actionsHint(ctx), ...leave];
  const open = resultHints(ctx.openMode, ctx.actionsKey).slice(0, 3);
  const goTo: Hint[] = ctx.row === "goto" ? [[`${ALT_LABEL}→`, "Go to its folder"]] : [];
  return [...open, ...actionsHint(ctx), ...goTo, ...leave];
}

/**
 * Lists the footer's key hints for a view. Results follow resultsHints; a
 * pick list names what ↵ does with confirmHint, and where esc goes back elsewhere than to a form says so with
 * pickBack (such as the folders a bookmark move goes to); a form
 * shows the hints it gives itself, or the stack form's, or the default
 * form hints; every other view has fixed hints.
 */
export function hintsFor(ctx: HintContext): Hint[] {
  if (ctx.kind === "results") return resultsHints(ctx);
  if (ctx.kind === "pick") return [HINTS.pick[0], ["↵", ctx.confirmHint], ["esc", ctx.pickBack ?? HINTS.pick[2][1]]];
  if (ctx.kind === "form" && ctx.formHints) return ctx.formHints;
  if (ctx.kind === "form" && ctx.stackForm) return STACK_FORM_HINTS;
  return HINTS[ctx.kind];
}
