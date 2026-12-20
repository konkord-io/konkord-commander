import { readFileSync, writeFileSync } from "node:fs";
import { dropUnreleased, formatChangelog } from "./changelog-format.mjs";
import { compareVersions } from "./live-version.mjs";

const SOURCE = new URL("../../CHANGELOG.md", import.meta.url);
const PAGE = new URL("../src/pages/changelog.md", import.meta.url);
const LIVE = new URL("../.live-version.json", import.meta.url);

/**
 * Builds the site's /changelog page from the repository's CHANGELOG.md:
 * adds the page's front matter and gives each version heading a stable
 * anchor such as #v1.1.0, so links can point at one version. Versions
 * newer than the one the Chrome Web Store serves (from .live-version.json,
 * written by live-version.mjs just before) are left out. Runs before every
 * start and build; the page itself is not committed.
 */
function main() {
  const { version } = JSON.parse(readFileSync(LIVE, "utf8"));
  const text = formatChangelog(dropUnreleased(readFileSync(SOURCE, "utf8"), version, compareVersions));
  writeFileSync(PAGE, `---\ntitle: Changelog\ndescription: What is new in each version of Konkord Commander.\n---\n\n# Changelog\n${text}`);
}

main();
