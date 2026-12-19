import { readFileSync, writeFileSync } from "node:fs";
import { formatChangelog } from "./changelog-format.mjs";

const SOURCE = new URL("../../CHANGELOG.md", import.meta.url);
const PAGE = new URL("../src/pages/changelog.md", import.meta.url);

/**
 * Builds the site's /changelog page from the repository's CHANGELOG.md:
 * adds the page's front matter and gives each version heading a stable
 * anchor such as #v1.1.0, so links can point at one version. Runs before
 * every start and build; the page itself is not committed.
 */
function main() {
  const text = formatChangelog(readFileSync(SOURCE, "utf8"));
  writeFileSync(PAGE, `---\ntitle: Changelog\ndescription: What is new in each version of Konkord Commander.\n---\n\n# Changelog\n${text}`);
}

main();
