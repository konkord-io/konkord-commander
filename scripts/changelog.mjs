import { readFileSync } from "node:fs";

export const CHANGELOG = new URL("../CHANGELOG.md", import.meta.url);
export const DRAFT_MARK = "<!-- draft: edit this section, then run pnpm release --tag -->";

/**
 * Reads CHANGELOG.md as text.
 */
export function readChangelog() {
  return readFileSync(CHANGELOG, "utf8");
}

/**
 * Finds the heading line of a version's section ("## 1.1.0 — 2026-12-19"),
 * or null when the changelog has none.
 */
export function sectionHeading(text, version) {
  const escaped = version.replace(/\./g, "\\.");
  return new RegExp(`^## ${escaped}(?: .*)?$`, "m").exec(text)?.[0] ?? null;
}

/**
 * Returns the body of a version's section: everything after its heading
 * up to the next version heading, trimmed, or null when there is none.
 */
export function sectionBody(text, version) {
  const heading = sectionHeading(text, version);
  if (!heading) return null;
  const start = text.indexOf(heading) + heading.length;
  const next = text.indexOf("\n## ", start);
  return text.slice(start, next === -1 ? undefined : next).trim();
}
