/**
 * Turns the repository's CHANGELOG.md text into the body of the site's
 * Changelog page: drops the top "# Changelog" title and any draft marker,
 * and gives each version heading a stable anchor such as {#v1.1.0}. It
 * accepts both hand-written headings ("## 1.0.0 — 2026-12-09") and Release
 * Please's ("## [1.1.0](compare-link) (2026-12-20)" or "## 1.1.0 (2026-12-20)").
 */
export function formatChangelog(text) {
  return text
    .replace(/^# Changelog\n/, "")
    .replace(/^(## \[?(\d+\.\d+\.\d+)\]?.*)$/gm, "$1 {#v$2}")
    .replace(/^<!-- draft:.*-->\n\n?/gm, "");
}

/**
 * Drops the version sections of CHANGELOG.md text that are newer than
 * live, the version the Chrome Web Store serves, so a release still in
 * Google's review stays off the site. compare orders two versions (see
 * compareVersions in live-version.mjs). Text above the first version and
 * headings without a version number are kept.
 */
export function dropUnreleased(text, live, compare) {
  const parts = text.split(/^(?=## )/m);
  return parts
    .filter((part) => {
      const version = /^## \[?(\d+\.\d+\.\d+)/.exec(part)?.[1];
      return !version || compare(version, live) <= 0;
    })
    .join("");
}
