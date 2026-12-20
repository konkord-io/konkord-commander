import { quantity, timeAgo } from "../../shared/text";
import { loadCommandTokens, type GithubCredential, type OwnerTokens } from "../../shared/tokens";
import { refreshMs, type CommandConfig } from "../../shared/commands";
import { rankByFields, splitTerms } from "../../shared/fuzzy";
import { commandText } from "../../shared/query";
import { commandSymbol } from "../live-settings";
import type { OwnerType, RepoSummary } from "../../shared/github-api";
import type { ActionDef, Provider, ResultItem, SearchResult } from "../../shared/types";
import { faviconUrl } from "../../shared/favicon";
import { repoFavoriteKey } from "../../shared/favorites";
import { openedFromIncognito } from "../incognito";
import { openUrl } from "../open";
import { matchListName } from "../lists";
import { loadRecent, recordOpen, REPO_RECENTS, type RecentOpen } from "../providers/recent";
import { copyUrlAction, markClose, resultItem, unknownAction } from "../providers/rows";
import { ownerPages, ownerUrl, repoUrl, type OwnerPage } from "./pages";
import { clearRepoCache, getCachedOwnerType, getCachedRepos, getOwnerType, getRepos } from "./repos";

const NAME_WEIGHT = 1;
const DESCRIPTION_WEIGHT = 0.35;
const ARCHIVED_PENALTY = 12;
const OPEN_PATHS: Record<string, string> = { issues: "/issues", pulls: "/pulls", actions: "/actions" };
const OWNER_ID_PREFIX = "owner:";
const PAGE_ACTION_PREFIX = "page:";
const OPEN_OWNER_ACTION = "openOwner";
const OWNERS_GROUP = "Orgs and users";
const REPOS_GROUP = "Repos";

interface RankedRepo {
  repo: RepoSummary;
  positions: number[][];
  close?: boolean;
}

/**
 * Fuzzy-ranks repos by "owner/name" first and description second, pushing
 * archived repos down and breaking ties by the most recent push. With
 * short set, as inside an org, the name is matched without "owner/", so
 * the match positions fit the title shown there.
 */
export function rankRepos(repos: RepoSummary[], terms: string[], limit: number, short = false): RankedRepo[] {
  return rankByFields(
    repos,
    terms,
    (repo) => [
      { text: short ? repoName(repo) : repo.fullName, weight: NAME_WEIGHT },
      { text: repo.description ?? "", weight: DESCRIPTION_WEIGHT },
    ],
    {
      limit,
      adjust: (repo, score) => score - (repo.archived ? ARCHIVED_PENALTY : 0),
      tieBreak: (a, b) => (b.pushedAt ?? "").localeCompare(a.pushedAt ?? ""),
    },
  ).map(({ item, positions, close }) => ({ repo: item, positions, ...(close ? { close } : {}) }));
}

/**
 * Gives a repo's name without its owner: "web" for "acme/web".
 */
function repoName(repo: RepoSummary): string {
  return repo.fullName.slice(repo.fullName.indexOf("/") + 1);
}

/**
 * Orders an org or user's repos the way the inside of its row lists them,
 * most recently pushed first, with repos never pushed to last.
 */
export function byLastPush(repos: RepoSummary[]): RepoSummary[] {
  return [...repos].sort((a, b) => (b.pushedAt ?? "").localeCompare(a.pushedAt ?? ""));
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
      byName.get(name) ?? { fullName: r.id, description: null, private: false, archived: false, fork: false, pushedAt: null, partial: true, openedAt: r.openedAt },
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
 * Says when a recently opened repo, not yet in the cached repo list, was
 * opened, such as "Opened just now" or "Opened 5 min ago", for its subtitle
 * until the list is cached and its description takes over.
 */
export function openedSubtitle(openedAt: number, now: number = Date.now()): string {
  return `Opened ${timeAgo(openedAt, now)}`;
}

/**
 * Converts a repo and its match positions into a palette row, titled
 * "owner/name", or just the name inside its org (short).
 */
function toItem(providerId: string, repo: RepoSummary, positions?: number[][], short = false): ResultItem {
  return resultItem(
    {
      id: repo.fullName,
      providerId,
      title: short ? repoName(repo) : repo.fullName,
      subtitle: repo.description || (repo.openedAt !== undefined ? openedSubtitle(repo.openedAt) : "No description"),
      detail: flags(repo),
      iconUrl: faviconUrl(repoUrl(repo.fullName)),
      favoriteKey: repoFavoriteKey(repo.fullName),
    },
    positions,
  );
}

/**
 * Says what an org or user row is under its name: "Organization · 8
 * repos" or "User · 2 repos" when its repo list is cached (count), just
 * "Organization" or "User" when it is not, and "GitHub" while even that
 * is not known yet.
 */
export function ownerSubtitle(type: OwnerType | null, count: number | null): string {
  const kind = type ?? "GitHub";
  return count === null ? kind : `${kind} · ${quantity(count, "repo")}`;
}

/**
 * Words the search field's placeholder inside an org or user.
 */
function ownerPlaceholder(owner: string): string {
  return `Search ${owner} repos`;
}

/**
 * Builds the row for one org or user of a command, entered like a folder:
 * ↵ or → shows its repos, ⌘↵ opens it on GitHub and ⌘K lists its pages.
 * Shown under Orgs and users below the favorite and recent repos when
 * nothing is typed, and above the repos when its name matches what was
 * typed (titleMatches).
 */
export function ownerItem(providerId: string, owner: string, type: OwnerType | null, count: number | null, titleMatches: number[] = []): ResultItem {
  return resultItem(
    {
      id: `${OWNER_ID_PREFIX}${owner}`,
      providerId,
      title: owner,
      subtitle: ownerSubtitle(type, count),
      iconUrl: faviconUrl(ownerUrl(owner)),
      group: OWNERS_GROUP,
      folder: true,
      folderKeys: {
        enterLabel: "Show repos",
        openLabel: "Open on GitHub",
        actionsLabel: "More pages",
        actionsTitle: `Pages for “${owner}”`,
        loadingText: `Loading ${owner}'s repos…`,
        placeholder: ownerPlaceholder(owner),
      },
    },
    [titleMatches],
  );
}

/**
 * Returns the owner name of an owner row, or null for a repo row.
 */
function ownerOf(item: ResultItem): string | null {
  return ownerOfId(item.id);
}

/**
 * Returns the owner name an owner row's id (or the folder id of an
 * entered org) stands for, or null for any other id.
 */
function ownerOfId(id: string | undefined): string | null {
  return id?.startsWith(OWNER_ID_PREFIX) ? id.slice(OWNER_ID_PREFIX.length) : null;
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

  /**
   * Builds the rows for the command's orgs and users from local data
   * only: each with its repo count when its list is cached. With a query,
   * every row is built, and those whose name matches it carry the match
   * positions; the others carry none.
   */
  async function ownerRows(query = ""): Promise<ResultItem[]> {
    return Promise.all(
      owners.map(async (o) => {
        const [type, cached] = await Promise.all([getCachedOwnerType(cmd.id, o), getCachedRepos(cmd.id, o)]);
        const matches = query ? matchListName(o, query) ?? [] : [];
        return ownerItem(cmd.id, o, type, cached ? cached.filter(shown).length : null, matches);
      }),
    );
  }

  /**
   * Lists the repos of the org or user the palette entered: with nothing
   * typed, most recently pushed first under "acme · most recently
   * pushed"; while typing, the best matches under "In acme", titled
   * without "owner/". Up to limit rows, with more set when there are
   * others. Comes back with the owner as the chip in the search field and
   * its own placeholder. Waits for the repo list to download when it is
   * not cached yet.
   */
  async function ownerSearch(entered: string, query: string, limit: number): Promise<SearchResult> {
    const owner = owners.find((o) => o.toLowerCase() === entered.toLowerCase());
    if (!owner) throw new Error(`${commandText(commandSymbol(), cmd.prefix)} no longer lists “${entered}”.`);
    const base = { folder: [{ id: `${OWNER_ID_PREFIX}${owner}`, title: owner }], placeholder: ownerPlaceholder(owner) };
    const list = (await ownerRepos(owner, await loadCommandTokens(cmd.id))).filter(shown);
    const terms = splitTerms(query);
    if (terms.length === 0) {
      const sorted = byLastPush(list);
      const group = `${owner} · most recently pushed`;
      const items = sorted.slice(0, limit).map((r) => ({ ...toItem(cmd.id, r, undefined, true), group }));
      return { ...base, items, ...(sorted.length > limit ? { more: true } : {}), ...(items.length ? {} : { message: `No repos in ${owner}` }) };
    }
    const ranked = rankRepos(list, terms, limit + 1, true);
    const group = `In ${owner}`;
    const items = ranked.slice(0, limit).map((r) => markClose({ ...toItem(cmd.id, r.repo, r.positions, true), group }, r.close));
    return { ...base, items, ...(ranked.length > limit ? { more: true } : {}), ...(items.length ? {} : { message: `Nothing in ${owner} matches` }) };
  }

  return {
    id: cmd.id,
    label: cmd.label,
    prefix: cmd.prefix,
    placeholder: `Search ${cmd.label} repos`,
    emptyText: "Type to search. Repos you open from here will be listed here.",
    listNoun: "repo",
    resultsGroup: REPOS_GROUP,
    topLabel: "all repos",

    /**
     * Fuzzy-searches the command's repos, up to limit matches with more
     * set when there are others, so the palette loads them as you scroll.
     * With nothing typed, lists the command's orgs and users under their
     * own header (the Favorites and Recents groups are added above them for
     * every source alike). That list uses only local data, and warms the
     * repo cache in the background. While typing, the orgs and users whose
     * name matches come first under Orgs and users, with the repos under
     * Repos below them. Inside an org or user the palette entered
     * (folderId), lists only its repos (see ownerSearch).
     */
    async search(query, limit, _ctx, folderId) {
      const entered = ownerOfId(folderId);
      if (entered) return ownerSearch(entered, query, limit);
      const terms = splitTerms(query);
      if (terms.length === 0) {
        const rows = await ownerRows();
        void repos().catch(() => {});
        return rows;
      }
      const owned = (await ownerRows(query)).filter((r) => r.titleMatches.length > 0);
      const all = (await repos()).filter(shown);
      const ranked = rankRepos(all, terms, limit + 1);
      const group = owned.length ? REPOS_GROUP : undefined;
      const items = [...owned, ...ranked.slice(0, limit).map((r) => markClose({ ...toItem(cmd.id, r.repo, r.positions), ...(group ? { group } : {}) }, r.close))];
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
          const repo = byKey.get(f.key) ?? { fullName: f.title.includes("/") ? f.title : f.key.slice(5), description: null, private: false, archived: false, fork: false, pushedAt: null, partial: true };
          return toItem(cmd.id, repo);
        });
    },

    /**
     * Opens an org or user's main page (⌘↵ on its row), which is not
     * remembered as recent, or a repo's page on GitHub and remembers the
     * repo as recently opened.
     */
    async open(item, mode, ctx) {
      const owner = ownerOf(item);
      if (owner) {
        await openUrl(ownerUrl(owner), mode, ctx);
        return;
      }
      if (!(await openedFromIncognito(ctx))) await recordOpen(item.id, REPO_RECENTS);
      await openUrl(repoUrl(item.id), mode, ctx);
    },

    /**
     * Lists the ⌘K actions: for an org or user row, Open on GitHub (which
     * ⌘↵ does on the row itself), its pages, Copy URL and the repo list
     * refresh; for a repo row, the repo actions.
     */
    async actions(item): Promise<ActionDef[]> {
      const owner = ownerOf(item);
      if (owner) {
        const pages = await pagesFor(owner);
        return [
          { id: OPEN_OWNER_ACTION, label: "Open on GitHub", kind: "open", icon: "open", shortcut: "↵" },
          ...pages.map((p): ActionDef => ({ id: `${PAGE_ACTION_PREFIX}${p.id}`, label: p.label, kind: "open", icon: "open" })),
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
     * Opens an org or user's main page or one of its other pages, or one
     * of the repo's tabs (issues, pull requests, Actions), in the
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
      if (owner && actionId === OPEN_OWNER_ACTION) {
        await openUrl(ownerUrl(owner), mode ?? "current", ctx);
        return;
      }
      if (owner && actionId.startsWith(PAGE_ACTION_PREFIX)) {
        const page = (await pagesFor(owner)).find((p) => `${PAGE_ACTION_PREFIX}${p.id}` === actionId);
        if (!page) throw unknownAction(actionId);
        await openUrl(page.url, mode ?? "current", ctx);
        return;
      }
      const path = OPEN_PATHS[actionId];
      if (!path) throw unknownAction(actionId);
      if (!(await openedFromIncognito(ctx))) await recordOpen(item.id, REPO_RECENTS);
      await openUrl(repoUrl(item.id, path), mode ?? "current", ctx);
    },
  };
}
