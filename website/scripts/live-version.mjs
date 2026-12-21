import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const EXTENSION_ID = "hgagoalnpidlmhjikbblhbaoenmllnjf";
const UPDATE_URL = `https://clients2.google.com/service/update2/crx?response=updatecheck&acceptformat=crx3&prodversion=140.0&x=id%3D${EXTENSION_ID}%26uc`;
const PACKAGE = new URL("../package.json", import.meta.url);
const BUILD_FILE = new URL("../.live-version.json", import.meta.url);
const SITE_FILE = new URL("../static/version.json", import.meta.url);

/**
 * Reads the version Chrome's update service serves from its update check
 * answer (the version attribute of the updatecheck element), or null when
 * the answer has none, such as for an unknown extension.
 */
export function parseServedVersion(xml) {
  return /<updatecheck\b[^>]*\sversion="(\d+(?:\.\d+)*)"/.exec(xml)?.[1] ?? null;
}

/**
 * Compares two dotted version numbers part by part: below zero when a is
 * older than b, zero when they are the same, above zero when a is newer.
 */
export function compareVersions(a, b) {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/**
 * Asks Chrome's update service, the one every Chrome asks for extension
 * updates, which version of Konkord Commander the Chrome Web Store serves
 * now. A version still in Google's review is not served yet.
 */
export async function fetchLiveVersion() {
  const res = await fetch(UPDATE_URL);
  if (!res.ok) throw new Error(`update check answered ${res.status}`);
  const version = parseServedVersion(await res.text());
  if (!version) throw new Error("update check named no version");
  return version;
}

/**
 * Settles the version the website shows: STORE_VERSION when set, else the
 * one the Chrome Web Store serves. Offline outside CI it falls back to the
 * version in the website's package.json, with a warning; in CI it fails,
 * so a release still in review never reaches the site. Writes it for the
 * build (.live-version.json, read by the config and the changelog page)
 * and for the published site (version.json, read by the scheduled check).
 * With --print it only prints the served version.
 */
async function main() {
  if (process.argv.includes("--print")) {
    console.log(await fetchLiveVersion());
    return;
  }
  let version = process.env.STORE_VERSION;
  if (!version) {
    try {
      version = await fetchLiveVersion();
    } catch (error) {
      if (process.env.CI) throw error;
      version = JSON.parse(readFileSync(PACKAGE, "utf8")).version;
      console.warn(`Could not ask the Chrome Web Store for its version (${error.message}); showing ${version} from package.json.`);
    }
  }
  const json = `${JSON.stringify({ version })}\n`;
  writeFileSync(BUILD_FILE, json);
  writeFileSync(SITE_FILE, json);
  console.log(`Website shows version ${version}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    console.error(`::error::${error.message}`);
    process.exit(1);
  });
}
