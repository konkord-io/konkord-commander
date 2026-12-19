import { quantity } from "../../shared/text";
import { loadCommandTokens, type GithubCredential, type OwnerTokens } from "../../shared/tokens";
import { refreshMs, type CommandConfig } from "../../shared/commands";
import { rankByFields, splitTerms } from "../../shared/fuzzy";
import { commandText } from "../../shared/query";
import { actionsKeyLabel, commandSymbol } from "../live-settings";
import type { OwnerType, RepoSummary } from "../../shared/github-api";
import type { ActionDef, Provider, ResultItem } from "../../shared/types";
import { faviconUrl } from "../../shared/favicon";
import { repoFavoriteKey } from "../../shared/favorites";
import { openUrl } from "../open";
import { loadRecent, recordOpen, REPO_RECENTS, type RecentOpen } from "../providers/recent";
import { copyUrlAction, resultItem, unknownAction } from "../providers/rows";
import { ownerPages, ownerUrl, repoUrl, type OwnerPage } from "./pages";
import { clearRepoCache, getCachedOwnerType, getCachedRepos, getOwnerType, getRepos } from "./repos";

const NAME_WEIGHT = 1;
const DESCRIPTION_WEIGHT = 0.35;
const ARCHIVED_PENALTY = 12;
const OPEN_PATHS: Record<string, string> = { issues: "/issues", pulls: "/pulls", actions: "/actions" };
const OWNER_ID_PREFIX = "owner:";
const PAGE_ACTION_PREFIX = "page:";
const OWNERS_GROUP = "Orgs and users";

interface RankedRepo {
  repo: RepoSummary;
  positions: number[][];
}

/**
 * Fuzzy-ranks repos by "owner/name" first and description second, pushing
 * archived repos down and breaking ties by the most recent push.
 */
export function rankRepos(repos: RepoSummary[], terms: string[], limit: number): RankedRepo[] {
  return rankByFields(
    repos,
    terms,
    (repo) => [
      { text: repo.fullName, weight: NAME_WEIGHT },
      { text: repo.description ?? "", weight: DESCRIPTION_WEIGHT },
    ],
    {
      limit,
      adjust: (repo, score) => score - (repo.archived ? ARCHIVED_PENALTY : 0),
      tieBreak: (a, b) => (b.pushedAt ?? "").localeCompare(a.pushedAt ?? ""),
    },
  ).map(({ item, positions }) => ({ repo: item, positions }));
}

/**
 * Picks the recently opened repos that belong to this command's owners,
 * newest first. Uses cached details where known; repos not in the cache
 * yet are still listed by name, so the empty list needs no network call.
 */
export function pickRecentRepos(owners: string[], known: RepoSummary[], recent: RecentOpen[], limit: number): RepoSummary[] {
  const ownerSet = new Set(owners.map((o) => o.toLowerCase()));
  const byName = new Map(known.map((r) => [r.fullName.toLowerCase(), r]));
  const seen = new Set<string>();
  const out: RepoSummary[] = [];
  for (const r of recent) {
    const name = r.id.toLowerCase();
    if (!ownerSet.has(name.split("/")[0]) || seen.has(name)) continue;
    seen.add(name);
    out.push(
      byName.get(name) ?? { fullName: r.id, description: null, private: false, archived: false, fork: false, pushedAt: null, partial: true },
    );
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Describes a repo's flags for the right-hand column of its row.
 */
function flags(repo: RepoSummary): string {
  if (repo.partial) return "";
  return [repo.private ? "Private" : "Public", repo.fork ? "Fork" : "", repo.archived ? "Archived" : ""]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Converts a repo and its match positions into a palette row.
 */
function toItem(providerId: string, repo: RepoSummary, positions?: number[][]): ResultItem {
  return resultItem(
    {
      id: repo.fullName,
      providerId,
      title: repo.fullName,
      subtitle: repo.description || (repo.partial ? "Recently opened" : "No description"),
      detail: flags(repo),
      iconUrl: faviconUrl(repoUrl(repo.fullName)),
      favoriteKey: repoFavoriteKey(repo.fullName),
    },
    positions,
  );
}

/**
 * Builds the row for one org or user of a command, shown below the
 * favorite and recent repos when nothing is typed. ↵ opens its main page; ⌘K lists its other
 * pages.
 */
function ownerItem(providerId: string, owner: string, type: OwnerType | null): ResultItem {
  return resultItem({
    id: `${OWNER_ID_PREFIX}${owner}`,
    providerId,
    title: owner,
    subtitle: type === "Organization" ? "Organization" : type === "User" ? "User" : "GitHub",
    detail: `${actionsKeyLabel()} for more pages`,
    iconUrl: faviconUrl(ownerUrl(owner)),
    group: OWNERS_GROUP,
  });
}

/**
 * Returns the owner name of an owner row, or null for a repo row.
 */
function ownerOf(item: ResultItem): string | null {
  return item.id.startsWith(OWNER_ID_PREFIX) ? item.id.slice(OWNER_ID_PREFIX.length) : null;
}

/**
 * Creates the provider behind a GitHub command such as /gha: it searches
 * the repos of every org and user the command lists, each with the token
 * saved for it in this command, and offers repo actions in the ⌘K menu.
 */
export function createGithubProvider(cmd: CommandConfig): Provider {
  const owners = cmd.github?.owners ?? [];
  const maxAge = refreshMs(cmd.github?.refresh);
  const includeArchived = cmd.github?.includeArchived === true;
  const refreshAction: ActionDef = {
    id: "refresh",
    label: `Refresh repo list for ${commandText(commandSymbol(), cmd.prefix)}`,
    kind: "run",
    busyLabel: "Refreshing repo lists from GitHub…",
    icon: "refresh",
  };

  /**
   * Tells whether a repo may be listed: archived repos only when the
   * command's "Include archived repos" setting is on. The cache keeps them
   * either way, so turning it on needs no new download.
   */
  function shown(repo: RepoSummary): boolean {
    return includeArchived || !repo.archived;
  }

  /**
   * Builds the credential for one owner from the tokens saved in this
   * command, or explains where to add the missing token. The single place
   * that words the missing-token message.
   */
  function credentialFor(owner: string, tokens: OwnerTokens): GithubCredential {
    const token = tokens[owner.toLowerCase()];
    if (!token) {
      throw new Error(`${commandText(commandSymbol(), cmd.prefix)} has no GitHub token for “${owner}” on this computer. Add one in ⚙ Settings → Commands.`);
    }
    return { id: cmd.id, ...token };
  }

  /**
   * Fetches one owner's repos with the token saved for that owner in this
   * command. Async so a missing token rejects instead of throwing, which
   * lets the other owners still load.
   */
  async function ownerRepos(owner: string, tokens: OwnerTokens): Promise<RepoSummary[]> {
    return getRepos(credentialFor(owner, tokens), owner, maxAge);
  }

  /**
   * Lists an org or user's top-level pages. Whether it is an org comes from
   * the repo cache or, if not known yet, from GitHub with the owner's token;
   * the account Settings page is added when that token belongs to the
   * owner.
   */
  async function pagesFor(owner: string): Promise<OwnerPage[]> {
    const cred = credentialFor(owner, await loadCommandTokens(cmd.id));
    const type = await getOwnerType(cred, owner);
    return ownerPages(owner, type, cred.login.toLowerCase() === owner.toLowerCase());
  }

  /**
   * Collects the repos of all the command's owners, each with its own
   * token. Owners that fail are skipped as long as at least one works; if
   * all fail, the first error is shown.
   */
  async function repos(): Promise<RepoSummary[]> {
    const tokens = await loadCommandTokens(cmd.id);
    const results = await Promise.allSettled(owners.map((o) => ownerRepos(o, tokens)));
    const ok = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
    const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
    if (ok.length === 0 && failed) throw failed.reason instanceof Error ? failed.reason : new Error(String(failed.reason));
    return ok;
  }

  return {
    id: cmd.id,
    label: cmd.label,
    prefix: cmd.prefix,
    placeholder: `Search ${cmd.label} repos`,
    emptyText: "Type to search. Repos you open from here will be listed here.",
    listNoun: "repo",
    resultsGroup: "Repos",

    /**
     * Fuzzy-searches the command's repos, up to limit matches with more
     * set when there are others, so the palette loads them as you scroll.
     * With nothing typed, lists the command's orgs and users under their
     * own header (the Favorites and Recents groups are added above them for
     * every source alike). That list uses only local data, and warms the
     * repo cache in the background.
     */
    async search(query, limit) {
      const terms = splitTerms(query);
      if (terms.length === 0) {
        const types = await Promise.all(owners.map((o) => getCachedOwnerType(cmd.id, o)));
        void repos().catch(() => {});
        return owners.map((o, i) => ownerItem(cmd.id, o, types[i]));
      }
      const all = (await repos()).filter(shown);
      const ranked = rankRepos(all, terms, limit + 1);
      const items = ranked.slice(0, limit).map((r) => toItem(cmd.id, r.repo, r.positions));
      return ranked.length > limit ? { items, more: true } : items;
    },

    /**
     * Lists the repos of this command's orgs and users opened through
     * Konkord Commander, newest first, for the Recents group and All
     * recents, from local data only (see pickRecentRepos). Archived repos
     * are left out unless the command includes them.
     */
    async recents(limit) {
      const [recent, cached] = await Promise.all([loadRecent(REPO_RECENTS), Promise.all(owners.map((o) => getCachedRepos(cmd.id, o)))]);
      const known = cached.flatMap((list) => list ?? []);
      return pickRecentRepos(owners, known, recent, Number.MAX_SAFE_INTEGER)
        .filter(shown)
        .slice(0, limit)
        .map((r) => toItem(cmd.id, r));
    },

    /**
     * Lists the favorite repos of this command's orgs and users for the
     * Favorites group, from the cached repo lists (a repo not cached yet
     * shows by name only).
     */
    async favorites(favs, limit) {
      const wanted = new Set(owners.map((o) => o.toLowerCase()));
      const cached = (await Promise.all(owners.map((o) => getCachedRepos(cmd.id, o)))).flatMap((list) => list ?? []);
      const byKey = new Map(cached.map((r) => [repoFavoriteKey(r.fullName), r]));
      return favs
        .filter((f) => f.key.startsWith("repo:") && wanted.has(f.key.slice(5).split("/")[0]))
        .slice(0, limit)
        .map((f) => {
          const repo = byKey.get(f.key) ?? { fullName: f.title || f.key.slice(5), description: null, private: false, archived: false, fork: false, pushedAt: null, partial: true };
          return toItem(cmd.id, repo);
        });
    },

    /**
     * Opens an org or user's main page, or a repo's page on GitHub and
     * remembers the repo as recently opened.
     */
    async open(item, mode, ctx) {
      const owner = ownerOf(item);
      if (owner) {
        await openUrl(ownerUrl(owner), mode, ctx);
        return;
      }
      await recordOpen(item.id, REPO_RECENTS);
      await openUrl(repoUrl(item.id), mode, ctx);
    },

    /**
     * Lists the ⌘K actions: an owner's pages and the repo list refresh for
     * an org or user row, or the repo actions for a repo row.
     */
    async actions(item): Promise<ActionDef[]> {
      const owner = ownerOf(item);
      if (owner) {
        const pages = await pagesFor(owner);
        return [
          ...pages.map((p): ActionDef => ({ id: `${PAGE_ACTION_PREFIX}${p.id}`, label: `Open ${p.label}`, kind: "open", icon: "open" })),
          copyUrlAction(ownerUrl(owner)),
          refreshAction,
        ];
      }
      const name = item.id;
      return [
        { id: "issues", label: "Open issues", kind: "open" },
        { id: "pulls", label: "Open pull requests", kind: "open" },
        { id: "actions", label: "Open Actions", kind: "open" },
        { id: "cloneSsh", label: "Copy clone URL (SSH)", kind: "copy", text: `git@github.com:${name}.git`, icon: "terminal" },
        { id: "cloneHttps", label: "Copy clone URL (HTTPS)", kind: "copy", text: repoUrl(name, ".git"), icon: "terminal" },
        { id: "copyUrl", label: "Copy repo URL", kind: "copy", text: repoUrl(name) },
        { id: "copyName", label: "Copy repo name", kind: "copy", text: name },
      ];
    },

    /**
     * Opens one of the repo's tabs (issues, pull requests, Actions), in the
     * tab, new tab or new window the modifier keys asked for, or refreshes
     * the command's repo lists by dropping its cache and downloading them
     * again for every org.
     */
    async runAction(item, actionId, _value, mode, ctx) {
      if (actionId === "refresh") {
        await clearRepoCache(cmd.id);
        const count = (await repos()).filter(shown).length;
        return `Repo list updated: ${quantity(count, "repo")}`;
      }
      const owner = ownerOf(item);
      if (owner && actionId.startsWith(PAGE_ACTION_PREFIX)) {
        const page = (await pagesFor(owner)).find((p) => `${PAGE_ACTION_PREFIX}${p.id}` === actionId);
        if (!page) throw unknownAction(actionId);
        await openUrl(page.url, mode ?? "current", ctx);
        return;
      }
      const path = OPEN_PATHS[actionId];
      if (!path) throw unknownAction(actionId);
      await recordOpen(item.id, REPO_RECENTS);
      await openUrl(repoUrl(item.id, path), mode ?? "current", ctx);
    },
  };
}
