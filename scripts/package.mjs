import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const releaseDir = join(root, "release");
const buildDir = join(releaseDir, "build");
const STORE_ICON_SIZE = "128";
const DEV_ONLY = ["ws://", "127.0.0.1", "localhost:"];

/**
 * Reads and parses a JSON file relative to the repository root.
 */
function readJson(path) {
  return JSON.parse(readFileSync(join(root, path), "utf8"));
}

/**
 * Stops the packaging with a message, so nothing half-checked gets zipped.
 */
function fail(message) {
  console.error(`[package] ${message}`);
  process.exit(1);
}

/**
 * Lists every file below a folder, as paths relative to it.
 */
function listFiles(dir) {
  return readdirSync(dir, { recursive: true })
    .map((name) => join(dir, name))
    .filter((path) => statSync(path).isFile())
    .map((path) => relative(dir, path));
}

/**
 * Makes sure the version is the same in package.json and the manifest,
 * since the store reads the manifest and the zip is named after it.
 */
function checkVersion() {
  const pkg = readJson("package.json").version;
  const manifest = readJson("public/manifest.json").version;
  if (pkg !== manifest) fail(`version mismatch: package.json has ${pkg}, public/manifest.json has ${manifest}`);
  return manifest;
}

/**
 * Builds the extension into release/build, never into dist/, so a running
 * `pnpm dev` keeps serving its own copy.
 */
function buildRelease() {
  rmSync(releaseDir, { recursive: true, force: true });
  execFileSync("pnpm", ["build"], { cwd: root, stdio: "inherit", env: { ...process.env, KONKORD_OUT_DIR: buildDir } });
}

/**
 * Checks the built extension: the manifest is there, no development-only
 * reload code slipped in, no source maps are shipped, and warns when the
 * 128px icon the store requires is missing.
 */
function checkBuild() {
  if (!existsSync(join(buildDir, "manifest.json"))) fail("build has no manifest.json");
  const files = listFiles(buildDir);
  const maps = files.filter((f) => f.endsWith(".map"));
  if (maps.length) fail(`source maps would be shipped: ${maps.join(", ")}`);
  for (const file of files.filter((f) => f.endsWith(".js"))) {
    const code = readFileSync(join(buildDir, file), "utf8");
    const hit = DEV_ONLY.find((s) => code.includes(s));
    if (hit) fail(`${file} contains development-only code ("${hit}")`);
  }
  const manifest = JSON.parse(readFileSync(join(buildDir, "manifest.json"), "utf8"));
  if (!manifest.icons?.[STORE_ICON_SIZE]) {
    console.warn(`[package] warning: manifest has no ${STORE_ICON_SIZE}px icon; the Chrome Web Store rejects uploads without one`);
  }
  return files.length;
}

/**
 * Zips the build with manifest.json at the top level, as the store
 * expects, and returns the zip's path.
 */
function zipBuild(version) {
  const zip = join(releaseDir, `konkord-commander-${version}.zip`);
  execFileSync("zip", ["-r", "-X", "-q", zip, "."], { cwd: buildDir, stdio: "inherit" });
  return zip;
}

const version = checkVersion();
buildRelease();
const count = checkBuild();
const zip = zipBuild(version);
console.log(`[package] ${relative(root, zip)} (${count} files, ${Math.round(statSync(zip).size / 1024)} KiB)`);
