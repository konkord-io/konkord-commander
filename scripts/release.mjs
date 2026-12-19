import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { CHANGELOG, DRAFT_MARK, readChangelog, sectionHeading } from "./changelog.mjs";

const MANIFEST = new URL("../public/manifest.json", import.meta.url);
const PACKAGE = new URL("../package.json", import.meta.url);
const SKIP = /^(Release \d|Merge )/;

/**
 * Runs git with the given arguments and returns its trimmed output.
 */
function git(...args) {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

/**
 * Stops the script with a message.
 */
function fail(message) {
  console.error(message);
  process.exit(1);
}

/**
 * Compares two x.y.z versions: negative, zero or positive like a sort.
 */
function compareVersions(a, b) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}

/**
 * Checks that the release runs from a clean, up-to-date main branch.
 */
function checkMain() {
  if (git("rev-parse", "--abbrev-ref", "HEAD") !== "main") fail("Run releases from the main branch.");
  if (git("status", "--porcelain")) fail("Commit or stash your changes first.");
  git("fetch", "--quiet", "origin", "main");
  if (git("rev-parse", "HEAD") !== git("rev-parse", "origin/main")) fail("main is not the same as origin/main: pull or push first.");
}

/**
 * Writes a JSON file with two-space indent and a final newline.
 */
function writeJson(url, data) {
  writeFileSync(url, `${JSON.stringify(data, null, 2)}\n`);
}

/**
 * Sorts commit subjects into Added, Changed and Fixed by their first
 * words, as a starting point to edit.
 */
function groupSubjects(subjects) {
  const groups = { Added: [], Changed: [], Fixed: [] };
  for (const subject of subjects) {
    if (/^fix|\bfix(es|ed)?\b/i.test(subject)) groups.Fixed.push(subject);
    else if (/^(add|new|introduce)/i.test(subject)) groups.Added.push(subject);
    else groups.Changed.push(subject);
  }
  return groups;
}

/**
 * Starts a release: raises the version in package.json and the manifest,
 * and drafts its CHANGELOG.md section from the commit subjects since the
 * last tag, marked as a draft to edit before tagging.
 */
function draft(version) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) fail("Give the version as x.y.z, such as 1.1.0.");
  checkMain();
  const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));
  if (compareVersions(version, manifest.version) <= 0) fail(`${version} must be higher than the current ${manifest.version}.`);
  const text = readChangelog();
  if (sectionHeading(text, version)) fail(`CHANGELOG.md already has a section for ${version}.`);
  const last = git("describe", "--tags", "--abbrev=0");
  const subjects = git("log", "--no-merges", "--format=%s", `${last}..HEAD`)
    .split("\n")
    .filter((s) => s && !SKIP.test(s));
  const groups = groupSubjects(subjects);
  const date = new Date().toISOString().slice(0, 10);
  const lists = Object.entries(groups)
    .filter(([, items]) => items.length)
    .map(([title, items]) => `### ${title}\n\n${items.map((s) => `- ${s}`).join("\n")}`)
    .join("\n\n");
  const section = `## ${version} — ${date}\n\n${DRAFT_MARK}\n\n${lists || "- "}\n\n`;
  const at = text.indexOf("\n## ");
  writeFileSync(CHANGELOG, at === -1 ? `${text.trimEnd()}\n\n${section}` : `${text.slice(0, at + 1)}${section}${text.slice(at + 1)}`);
  manifest.version = version;
  writeJson(MANIFEST, manifest);
  const pkg = JSON.parse(readFileSync(PACKAGE, "utf8"));
  pkg.version = version;
  writeJson(PACKAGE, pkg);
  console.log(`Drafted ${version} in CHANGELOG.md from ${subjects.length} commits since ${last}, and raised the version.`);
  console.log("Edit the section for users (and remove the draft line), then run: pnpm release --tag");
}

/**
 * Finishes a release: checks the changelog section is edited, runs the
 * type check and tests, commits "Release x.y.z", tags vx.y.z and pushes
 * main and the tag together, which starts the Release workflow.
 */
function tag() {
  if (git("rev-parse", "--abbrev-ref", "HEAD") !== "main") fail("Run releases from the main branch.");
  const { version } = JSON.parse(readFileSync(MANIFEST, "utf8"));
  const pkg = JSON.parse(readFileSync(PACKAGE, "utf8"));
  if (pkg.version !== version) fail(`package.json says ${pkg.version} but the manifest says ${version}.`);
  const text = readChangelog();
  if (!sectionHeading(text, version)) fail(`CHANGELOG.md has no section for ${version}: run pnpm release ${version} first.`);
  if (text.includes(DRAFT_MARK)) fail("CHANGELOG.md still has the draft line: edit the section and remove it.");
  if (git("tag", "--list", `v${version}`)) fail(`The tag v${version} already exists.`);
  execFileSync("pnpm", ["typecheck"], { stdio: "inherit" });
  execFileSync("pnpm", ["test"], { stdio: "inherit" });
  git("add", "CHANGELOG.md", "package.json", "public/manifest.json");
  git("commit", "-m", `Release ${version}`);
  git("tag", "-a", `v${version}`, "-m", `Konkord Commander ${version}`);
  git("push", "--atomic", "origin", "main", `v${version}`);
  console.log(`Pushed v${version}. Approve the chrome-web-store deployment in GitHub Actions → Release.`);
}

const arg = process.argv[2];
if (arg === "--tag") tag();
else if (arg) draft(arg);
else fail("Usage: pnpm release <x.y.z>   (draft)   |   pnpm release --tag   (commit, tag and push)");
