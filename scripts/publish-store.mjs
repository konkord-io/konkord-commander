import { readFileSync } from "node:fs";

const API = process.env.CWS_API_BASE ?? "https://chromewebstore.googleapis.com";
const POLL_MS = 5000;
const POLL_LIMIT = 60;

/**
 * Reads a required environment variable, or stops with a message naming it.
 */
function env(name) {
  const value = process.env[name];
  if (!value) fail(`${name} is not set`);
  return value;
}

/**
 * Stops the release with a GitHub Actions error annotation.
 */
function fail(message) {
  console.error(`::error::${message}`);
  process.exit(1);
}

/**
 * Calls the Chrome Web Store API and returns its JSON answer, failing with
 * the API's own error text on any non-2xx response.
 */
async function call(method, url, token, body) {
  const res = await fetch(url, { method, headers: { Authorization: `Bearer ${token}`, ...(body && !(body instanceof Uint8Array) ? { "Content-Type": "application/json" } : {}) }, body: body instanceof Uint8Array ? body : body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  if (!res.ok) fail(`${method} ${url} failed with ${res.status}: ${text}`);
  return text ? JSON.parse(text) : {};
}

/**
 * Waits for an asynchronous upload to finish by polling fetchStatus, and
 * returns the final upload state.
 */
async function waitForUpload(item, token) {
  for (let i = 0; i < POLL_LIMIT; i++) {
    await new Promise((r) => setTimeout(r, POLL_MS));
    const status = await call("GET", `${API}/v2/${item}:fetchStatus`, token);
    const state = status.lastAsyncUploadState;
    console.log(`Upload state: ${state}`);
    if (state !== "IN_PROGRESS" && state !== "UPLOAD_IN_PROGRESS") return state;
  }
  fail(`upload still in progress after ${(POLL_MS * POLL_LIMIT) / 1000} seconds`);
}

/**
 * Uploads the release zip to the existing store item, then submits it for
 * review so it goes live as soon as Google approves it.
 */
async function main() {
  const [zipPath] = process.argv.slice(2);
  if (!zipPath) fail("usage: node scripts/publish-store.mjs <zip>");
  const token = env("CWS_ACCESS_TOKEN");
  const item = `publishers/${env("CWS_PUBLISHER_ID")}/items/${env("CWS_EXTENSION_ID")}`;

  const upload = await call("POST", `${API}/upload/v2/${item}:upload`, token, new Uint8Array(readFileSync(zipPath)));
  let state = upload.uploadState;
  console.log(`Uploaded ${zipPath}: ${state}${upload.crxVersion ? ` (version ${upload.crxVersion})` : ""}`);
  if (state === "IN_PROGRESS" || state === "UPLOAD_IN_PROGRESS") state = await waitForUpload(item, token);
  if (state !== "SUCCEEDED") fail(`upload ended in state ${state}`);

  const published = await call("POST", `${API}/v2/${item}:publish`, token, { publishType: "DEFAULT_PUBLISH" });
  for (const w of published.warningInfo?.warnings ?? []) console.log(`::warning::${w.reason}: ${w.description}`);
  console.log(`Submitted: ${published.state}`);
  if (published.state === "REJECTED" || published.state === "CANCELLED") fail(`submission ended in state ${published.state}`);
}

await main();
