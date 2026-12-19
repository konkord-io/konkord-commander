import { readChangelog, sectionBody } from "./changelog.mjs";

/**
 * Prints the changelog section of the version given as the only argument
 * (such as 1.1.0 or v1.1.0), for the GitHub Release notes. Fails when the
 * changelog has no section for it.
 */
function main() {
  const version = (process.argv[2] ?? "").replace(/^v/, "");
  const body = version ? sectionBody(readChangelog(), version) : null;
  if (!body) {
    console.error(`CHANGELOG.md has no section for ${version || "(no version given)"}`);
    process.exit(1);
  }
  process.stdout.write(`${body}\n`);
}

main();
