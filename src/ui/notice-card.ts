import type { ActionIcon } from "../shared/action-icons";
import { el } from "../shared/dom";
import type { Notice } from "../shared/types";
import { ALT_LABEL } from "./palette-hints";

export type NoticeTarget = "settings" | "manual" | "changelog";

export interface NoticeButton {
  label: string;
  target: NoticeTarget;
}

export interface NoticeContent {
  icon: ActionIcon;
  title: string;
  body: string;
  buttons: NoticeButton[];
}

const WELCOME_BODY = "Search bookmarks, tabs, history, GitHub repos and your own services from any page. Make it yours in Settings, or read the manual to get up and running.";
const UPDATE_BODY = "See what changed in this version.";

/**
 * Says what the card shows for a notice: a welcome with Open settings
 * (when the palette can open Settings) and Read the manual, or "Updated to"
 * the new version with What's new. The first button is the one ⌥↵ runs.
 */
export function noticeContent(notice: Notice, canOpenSettings: boolean): NoticeContent {
  if (notice.kind === "update") {
    return { icon: "gift", title: `Updated to ${notice.version}`, body: UPDATE_BODY, buttons: [{ label: "What's new", target: "changelog" }] };
  }
  const settings: NoticeButton[] = canOpenSettings ? [{ label: "Open settings", target: "settings" }] : [];
  return { icon: "sparkle", title: "Welcome to Konkord Commander", body: WELCOME_BODY, buttons: [...settings, { label: "Read the manual", target: "manual" }] };
}

/**
 * Builds the notice card that sits between the search field and the
 * results: an icon in the accent colour, a title, one or two lines of text,
 * the buttons (the first one filled, with its ⌥↵ key on it) and a × in the
 * corner with its ⌥⌫ key beside it. The keys live in the card rather than
 * the footer, which cuts off hints that do not fit. A button calls
 * onButton with its target and × calls onDismiss. Pressing a button with
 * the mouse never takes focus from the search field.
 */
export function createNoticeCard(
  content: NoticeContent,
  icon: (name: ActionIcon) => SVGSVGElement,
  onButton: (target: NoticeTarget) => void,
  onDismiss: () => void,
): HTMLElement {
  const card = el("div", "bp-notice");
  card.setAttribute("role", "status");
  const badge = el("div", "bp-notice-icon");
  badge.append(icon(content.icon));
  const main = el("div", "bp-notice-main");
  const buttons = el("div", "bp-notice-buttons");
  content.buttons.forEach((b, i) => {
    const button = el("button", `bp-notice-button${i === 0 ? " bp-notice-primary" : ""}`, b.label);
    button.type = "button";
    if (i === 0) {
      button.setAttribute("aria-label", b.label);
      button.setAttribute("aria-keyshortcuts", "Alt+Enter");
      button.append(el("kbd", "bp-notice-key", `${ALT_LABEL}↵`));
    }
    button.addEventListener("click", () => onButton(b.target));
    buttons.append(button);
  });
  main.append(el("div", "bp-notice-title", content.title), el("div", "bp-notice-body", content.body), buttons);
  const close = el("button", "bp-notice-close");
  close.type = "button";
  close.title = "Dismiss";
  close.setAttribute("aria-label", "Dismiss");
  close.setAttribute("aria-keyshortcuts", "Alt+Backspace");
  close.append(icon("close"));
  close.addEventListener("click", onDismiss);
  const dismiss = el("div", "bp-notice-dismiss");
  dismiss.append(el("kbd", "bp-notice-key", `${ALT_LABEL}⌫`), close);
  card.append(badge, main, dismiss);
  card.addEventListener("mousedown", (e) => e.preventDefault());
  return card;
}
