import { BUILTIN_ID, type BuiltinType } from "../../shared/commands";
import { faviconUrl } from "../../shared/favicon";
import type { Provider, ResultItem } from "../../shared/types";
import { openUrl } from "../open";
import { resultItem } from "./rows";

export const ABOUT_PROVIDER_ID = BUILTIN_ID.about;
const ABOUT_PREFIX: BuiltinType = "about";
export const REPO_URL = "https://github.com/konkord-io/konkord-commander";
export const LICENSE_URL = `${REPO_URL}/blob/main/LICENSE`;
const COPYRIGHT = "Copyright © 2026 Jakob Vad Nielsen and contributors";

export const MANUAL_URL = "https://commander.konkord.io/docs";
export const CHANGELOG_URL = "https://commander.konkord.io/changelog";
export const FEEDBACK_URL = `${REPO_URL}/discussions`;

const LINKS: { id: string; title: string; subtitle: string; url: string }[] = [
  { id: "manual", title: "Manual", subtitle: MANUAL_URL, url: MANUAL_URL },
  { id: "changelog", title: "Changelog", subtitle: "What is new in each version", url: CHANGELOG_URL },
  { id: "feedback", title: "Send feedback", subtitle: "Ask, suggest or report in GitHub Discussions", url: FEEDBACK_URL },
  { id: "repo", title: "GitHub repository", subtitle: REPO_URL, url: REPO_URL },
  { id: "license", title: "MIT License", subtitle: "Free to use, change and share", url: LICENSE_URL },
];

/**
 * Builds the about rows: the manual, the changelog, sending feedback, the
 * repository and the license, each with its site's icon.
 */
function linkRows(): ResultItem[] {
  return LINKS.map((link) =>
    resultItem({ id: link.id, providerId: ABOUT_PROVIDER_ID, title: link.title, subtitle: link.subtitle, iconUrl: faviconUrl(link.url) }),
  );
}

/**
 * The built-in /about command: a card with the logo, name, version and
 * license, and rows that open the manual (the site's docs), the
 * changelog, GitHub Discussions for feedback, the GitHub repository and
 * the license text. Anything typed after
 * /about is ignored, since there are only a few rows.
 */
export const aboutProvider: Provider = {
  id: ABOUT_PROVIDER_ID,
  label: "About",
  prefix: ABOUT_PREFIX,
  placeholder: "About Konkord Commander",
  card: {
    title: "Konkord Commander",
    subtitle: `Version ${chrome.runtime.getManifest().version}`,
    note: `Open source under the MIT License. ${COPYRIGHT}.`,
  },

  /**
   * Returns the about rows, whatever was typed.
   */
  async search() {
    return linkRows();
  },

  /**
   * Opens the chosen link the way the modifier keys asked.
   */
  async open(item, mode, ctx) {
    const link = LINKS.find((l) => l.id === item.id);
    if (!link) return;
    await openUrl(link.url, mode, ctx);
  },
};
