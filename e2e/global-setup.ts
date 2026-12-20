import { execSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { TestProject } from "vitest/node";

/**
 * Builds the extension into a fresh temp folder (never dist/, which the dev
 * server uses) and makes a test copy whose manifest also grants
 * host_permissions for every site. The tests need that only to inject the
 * palette without a real keypress, since Chrome's command shortcuts can't be
 * pressed from a test; the page-side attacks don't depend on it. The copy's
 * path is handed to the tests as the provided value "extensionDir", and the
 * folder is removed after the run.
 */
export default function setup(project: TestProject): () => void {
  const root = resolve(import.meta.dirname, "..");
  const dir = mkdtempSync(join(tmpdir(), "konkord-e2e-"));
  const build = join(dir, "build");
  const ext = join(dir, "ext");
  execSync("pnpm build", { cwd: root, env: { ...process.env, KONKORD_OUT_DIR: build }, stdio: "ignore" });
  cpSync(build, ext, { recursive: true });
  const manifestPath = join(ext, "manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  manifest.host_permissions = ["<all_urls>"];
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  project.provide("extensionDir", ext);
  return () => rmSync(dir, { recursive: true, force: true });
}

declare module "vitest" {
  export interface ProvidedContext {
    extensionDir: string;
  }
}
