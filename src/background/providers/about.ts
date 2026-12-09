import { BUILTIN_PREFIXES } from "../../shared/commands";
import { faviconUrl } from "../../shared/favicon";
import type { Provider, ResultItem } from "../../shared/types";
import { openUrl } from "../open";
import { resultItem } from "./rows";

const ABOUT_PROVIDER_ID = "builtin:about";
const ABOUT_PREFIX = BUILTIN_PREFIXES[2];
export const REPO_URL = "https://github.com/konkord-io/konkord-commander";
export const LICENSE_URL = `${REPO_URL}/blob/main/LICENSE`;
const COPYRIGHT = "Copyright © 2026 Konkord Commander contributors";

const LINKS: { id: string; title: string; subtitle: string; url: string }[] = [
  { id: "repo", title: "GitHub repository", subtitle: REPO_URL.replace(/^https:\/\//, ""), url: REPO_URL },
  { id: "license", title: "MIT License", subtitle: "Free to use, change and share", url: LICENSE_URL },
];

/**
 * Builds the two about rows, the repository and the license, each with
 * GitHub's icon.
 */
function linkRows(): ResultItem[] {
  return LINKS.map((link) =>
    resultItem({ id: link.id, providerId: ABOUT_PROVIDER_ID, title: link.title, subtitle: link.subtitle, iconUrl: faviconUrl(link.url) }),
  );
}

/**
 * The built-in /about command: a card with the logo, name, version and
 * license, and rows that open the GitHub repository and the license text.
 * Anything typed after /about is ignored, since there are only two rows.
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
   * Returns the repository and license rows, whatever was typed.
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
