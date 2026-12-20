import { el } from "../shared/dom";
import { saveSettings, type Settings } from "../shared/settings";
import { button, byId } from "./dom";

/**
 * Wires the Never autostack list under Autostack: one row per site kept
 * out of autostacking (⌘K on an autostack → Don't autostack this site),
 * each with Remove. The list only shows while it holds a site. Returns a
 * hook that redraws it when the settings change.
 */
export function initAutostackSkip(settings: Settings): (next: Settings) => void {
  const box = byId("history-autostack-skip");
  const card = byId("history-autostack-skip-list");

  /**
   * Draws a row for each site, or hides the list when there is none.
   */
  const render = (hosts: string[]): void => {
    box.hidden = hosts.length === 0;
    card.replaceChildren(
      ...hosts.map((host) => {
        const row = el("div", "opt-row opt-list-row");
        const text = el("span", "opt-text");
        text.append(el("span", "opt-label", host));
        row.append(
          text,
          button("Remove", () => void saveSettings({ historyAutostackSkip: hosts.filter((h) => h !== host) }), "opt-button opt-ghost"),
        );
        return row;
      }),
    );
  };

  render(settings.historyAutostackSkip);
  return (next) => render(next.historyAutostackSkip);
}
