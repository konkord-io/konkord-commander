const GITHUB_API = "https://api.github.com";
export const DEVICE_FLOW_PERMISSIONS = ["https://github.com/*"];
const OAUTH_SCOPES = "repo read:org";
export const GITHUB_CLIENT_ID: string = "";
export const SIGN_IN_EXPIRED = "The sign-in code expired. Start again.";
export const TOKEN_NAME_MAX = 40;

/**
 * Builds the address of GitHub's "new fine-grained token" page with the
 * form filled in for one org or user: a name, a description, that account
 * as the resource owner, a year's lifetime and read access to repository
 * metadata, which is all listing and searching repos needs. GitHub cannot
 * pre-select "All repositories", so the person still picks that.
 */
export function tokenCreationUrl(owner: string): string {
  const params = new URLSearchParams({
    name: `Konkord Commander (${owner})`.slice(0, TOKEN_NAME_MAX),
    description: "Lets Konkord Commander list and search these repos.",
    target_name: owner,
    expires_in: "366",
    metadata: "read",
  });
  return `https://github.com/settings/personal-access-tokens/new?${params}`;
}
const REQUEST_TIMEOUT_MS = 20_000;
const PARALLEL_PAGES = 6;

export interface Viewer {
  login: string;
  name: string | null;
  scopes: string[];
}

export type OwnerType = "Organization" | "User";

export interface RepoSummary {
  fullName: string;
  description: string | null;
  private: boolean;
  archived: boolean;
  fork: boolean;
  pushedAt: string | null;
  partial?: boolean;
  openedAt?: number;
}

export interface DeviceCode {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
}

export type DevicePoll =
  | { status: "done"; token: string }
  | { status: "pending" }
  | { status: "slow_down"; interval: number }
  | { status: "failed"; message: string };

/**
 * Reads the URL of one relation ("next", "last", …) from a GitHub Link
 * header, or null when the header has none.
 */
function linkUrl(link: string | null, rel: string): string | null {
  if (!link) return null;
  for (const part of link.split(",")) {
    const m = new RegExp(`<([^>]+)>\\s*;\\s*rel="${rel}"`).exec(part);
    if (m) return m[1];
  }
  return null;
}

/**
 * Reads the "next" page URL from a GitHub Link header, or null on the last
 * page.
 */
export function parseNextLink(link: string | null): string | null {
  return linkUrl(link, "next");
}

/**
 * Turns an API path such as "/user" into a full GitHub API URL. A full URL
 * (such as a Link header's next page) is accepted only when its origin is
 * exactly https://api.github.com, so the token can never be sent anywhere
 * else; any other origin throws.
 */
export function apiUrl(pathOrUrl: string): string {
  const url = new URL(pathOrUrl, `${GITHUB_API}/`);
  if (url.origin !== GITHUB_API) throw new Error(`Refusing to send the GitHub token to ${url.origin}.`);
  return url.toString();
}

/**
 * Sends a request to GitHub and turns a timeout or a network failure into a
 * readable error, so every call shows the same wording. "what" names the
 * thing being fetched, for the timeout message.
 */
async function send(url: string, init: RequestInit, what: string): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch (err) {
    if ((err as Error).name === "TimeoutError") throw new Error(`GitHub did not answer in time for ${what}. Try again.`);
    throw new Error("Could not reach GitHub. Check your connection.");
  }
}

/**
 * Posts a form to one of GitHub's OAuth endpoints and returns the HTTP
 * status with the parsed JSON answer, with the same timeout and network
 * error handling as API calls.
 */
async function postForm<T>(url: string, params: Record<string, string>): Promise<{ ok: boolean; status: number; body: T }> {
  const res = await send(
    url,
    {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(params),
    },
    "the sign-in",
  );
  return { ok: res.ok, status: res.status, body: (await res.json()) as T };
}

/**
 * Turns a failed GitHub API response into an error message a person can act
 * on: bad token, single sign-on not authorized, rate limit, or no access.
 */
export async function describeError(res: Response, what: string): Promise<string> {
  const sso = res.headers.get("x-github-sso");
  if (res.status === 401) return "The GitHub token is invalid or has expired.";
  if (sso) {
    const url = /url=(\S+)/.exec(sso)?.[1];
    return `Authorize this token for single sign-on to see ${what}${url ? `: ${url}` : "."}`;
  }
  if ((res.status === 403 || res.status === 429) && res.headers.get("x-ratelimit-remaining") === "0") {
    const reset = Number(res.headers.get("x-ratelimit-reset")) * 1000;
    const at = reset ? new Date(reset).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "later";
    return `GitHub rate limit reached; it resets at ${at}.`;
  }
  if (res.status === 404) return `No access to ${what}.`;
  let detail = "";
  try {
    detail = ((await res.json()) as { message?: string }).message ?? "";
  } catch {
    detail = "";
  }
  return `GitHub error ${res.status} for ${what}${detail ? `: ${detail}` : ""}`;
}

/**
 * Calls the GitHub REST API with a token and returns the response, or
 * throws with a readable message when GitHub refuses.
 */
async function ghFetch(token: string, pathOrUrl: string, what: string): Promise<Response> {
  const res = await send(
    apiUrl(pathOrUrl),
    {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
    },
    what,
  );
  if (!res.ok) throw new Error(await describeError(res, what));
  return res;
}

/**
 * Reads the page number of the "last" page from a GitHub Link header, or
 * null when the response is the only page.
 */
export function parseLastPage(link: string | null): number | null {
  const last = linkUrl(link, "last");
  if (!last) return null;
  const page = Number(new URL(last).searchParams.get("page"));
  return Number.isInteger(page) && page > 1 ? page : null;
}

/**
 * Fetches every page of a GitHub list endpoint. The first page's Link
 * header says how many pages there are, so the rest are fetched in
 * parallel, a few at a time, which makes large orgs load many times faster
 * than following "next" links one by one. Falls back to following "next"
 * links when GitHub gives no "last" link.
 */
async function fetchAll<T>(token: string, path: string, what: string): Promise<T[]> {
  /**
   * Parses one page's body as a list, failing with a readable message when
   * GitHub sends anything else.
   */
  const asList = async (res: Response): Promise<T[]> => {
    const body: unknown = await res.json();
    if (!Array.isArray(body)) throw new Error(`GitHub sent an unexpected answer for ${what}.`);
    return body as T[];
  };
  const first = await ghFetch(token, path, what);
  const out: T[] = await asList(first);
  const link = first.headers.get("link");
  const last = parseLastPage(link);
  if (last == null) {
    let next = parseNextLink(link);
    while (next) {
      const res = await ghFetch(token, next, what);
      out.push(...(await asList(res)));
      next = parseNextLink(res.headers.get("link"));
    }
    return out;
  }
  /**
   * Builds the URL of one numbered page of the same list.
   */
  const pageUrl = (page: number): string => {
    const u = new URL(apiUrl(path));
    u.searchParams.set("page", String(page));
    return u.toString();
  };
  const pages: T[][] = [];
  for (let start = 2; start <= last; start += PARALLEL_PAGES) {
    const batch = [];
    for (let page = start; page < start + PARALLEL_PAGES && page <= last; page++) {
      batch.push(ghFetch(token, pageUrl(page), what).then(asList));
    }
    pages.push(...(await Promise.all(batch)));
  }
  return out.concat(...pages);
}

/**
 * Returns who a token belongs to and which OAuth scopes it carries.
 */
export async function getViewer(token: string): Promise<Viewer> {
  const res = await ghFetch(token, "/user", "your account");
  const body = (await res.json()) as { login: string; name: string | null };
  const scopes = (res.headers.get("x-oauth-scopes") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return { login: body.login, name: body.name, scopes };
}

/**
 * Lists the orgs a token can see, used to suggest owners for commands.
 */
export async function listViewerOrgs(token: string): Promise<string[]> {
  const orgs = await fetchAll<{ login: string }>(token, "/user/orgs?per_page=100", "your organizations");
  return orgs.map((o) => o.login);
}

/**
 * Picks the endpoint that lists every repo of an owner the token can see:
 * the org endpoint for organizations, the authenticated-user endpoint for
 * your own account (so private repos are included), and the public user
 * endpoint for other people.
 */
export function reposPath(owner: string, ownerType: OwnerType, viewerLogin: string): string {
  if (ownerType === "Organization") return `/orgs/${encodeURIComponent(owner)}/repos?type=all&per_page=100`;
  if (owner.toLowerCase() === viewerLogin.toLowerCase()) return "/user/repos?affiliation=owner&visibility=all&per_page=100";
  return `/users/${encodeURIComponent(owner)}/repos?type=owner&per_page=100`;
}

/**
 * Asks GitHub whether a name belongs to an organization or a user.
 */
export async function fetchOwnerType(token: string, owner: string): Promise<OwnerType> {
  const res = await ghFetch(token, `/users/${encodeURIComponent(owner)}`, `“${owner}”`);
  const { type } = (await res.json()) as { type: string };
  return type === "Organization" ? "Organization" : "User";
}

/**
 * Downloads the full repo list of one org or user, keeping only the fields
 * the palette needs, together with whether the owner is an org or a user.
 */
export async function fetchOwnerRepos(
  token: string,
  owner: string,
  viewerLogin: string,
): Promise<{ ownerType: OwnerType; repos: RepoSummary[] }> {
  const ownerType = await fetchOwnerType(token, owner);
  type Raw = { full_name: string; description: string | null; private: boolean; archived: boolean; fork: boolean; pushed_at: string | null };
  const raw = await fetchAll<Raw>(token, reposPath(owner, ownerType, viewerLogin), `the repos of “${owner}”`);
  const repos = raw.map((r) => ({
    fullName: r.full_name,
    description: r.description,
    private: r.private,
    archived: r.archived,
    fork: r.fork,
    pushedAt: r.pushed_at,
  }));
  return { ownerType, repos };
}

/**
 * Starts GitHub's device sign-in: returns the code the person enters on
 * github.com/login/device.
 */
export async function requestDeviceCode(clientId: string): Promise<DeviceCode> {
  const { ok, status, body } = await postForm<DeviceCode & { error_description?: string }>(
    "https://github.com/login/device/code",
    { client_id: clientId, scope: OAUTH_SCOPES },
  );
  if (!ok || !body.device_code) throw new Error(body.error_description ?? `GitHub sign-in failed (${status}).`);
  return body;
}

/**
 * Asks GitHub once whether the person has finished the device sign-in.
 */
export async function pollDeviceToken(clientId: string, deviceCode: string): Promise<DevicePoll> {
  const { status, body } = await postForm<{ access_token?: string; error?: string; error_description?: string; interval?: number }>(
    "https://github.com/login/oauth/access_token",
    {
      client_id: clientId,
      device_code: deviceCode,
      grant_type: "urn:ietf:params:oauth:grant-type:device_code",
    },
  );
  if (body.access_token) return { status: "done", token: body.access_token };
  if (body.error === "authorization_pending") return { status: "pending" };
  if (body.error === "slow_down") return { status: "slow_down", interval: body.interval ?? 10 };
  if (body.error === "expired_token") return { status: "failed", message: SIGN_IN_EXPIRED };
  if (body.error === "access_denied") return { status: "failed", message: "Sign-in was cancelled on GitHub." };
  return { status: "failed", message: body.error_description ?? `GitHub sign-in failed (${body.error ?? status}).` };
}
