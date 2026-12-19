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
