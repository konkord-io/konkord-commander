import { loadCommandTokens, type OwnerTokens } from "../../shared/tokens";
import type { CommandConfig } from "../../shared/commands";
import { matchFields, splitTerms } from "../../shared/fuzzy";
import type { RepoSummary } from "../../shared/github-api";
import type { ActionDef, OpenMode, Provider, ResultItem } from "../../shared/types";
import { faviconUrl } from "../favicon";
import { openUrl } from "../open";
import { loadRecent, recordOpen, REPO_RECENTS, type RecentOpen } from "../providers/recent";
import { getRepos } from "./repos";

const RECENT_LIMIT = 10;
const NAME_WEIGHT = 1;
const DESCRIPTION_WEIGHT = 0.35;
const ARCHIVED_PENALTY = 12;
const OPEN_PATHS: Record<string, string> = { issues: "/issues", pulls: "/pulls", actions: "/actions" };

export interface RankedRepo {
  repo: RepoSummary;
  positions: number[][];
}

/**
 * Fuzzy-ranks repos by "owner/name" first and description second, pushing
 * archived repos down and breaking ties by the most recent push.
 */
export function rankRepos(repos: RepoSummary[], terms: string[], limit: number): RankedRepo[] {
  const scored: (RankedRepo & { score: number })[] = [];
  for (const repo of repos) {
    const m = matchFields(terms, [
      { text: repo.fullName, weight: NAME_WEIGHT },
      { text: repo.description ?? "", weight: DESCRIPTION_WEIGHT },
    ]);
    if (m) scored.push({ repo, positions: m.positions, score: m.score - (repo.archived ? ARCHIVED_PENALTY : 0) });
  }
  scored.sort((a, b) => b.score - a.score || (b.repo.pushedAt ?? "").localeCompare(a.repo.pushedAt ?? ""));
  return scored.slice(0, limit);
}

/**
 * Picks the repos this command covers that were opened through Konkord
 * Commander, newest first, matching names case-insensitively.
 */
export function pickRecentRepos(repos: RepoSummary[], recent: RecentOpen[], limit: number): RepoSummary[] {
  const byName = new Map(repos.map((r) => [r.fullName.toLowerCase(), r]));
  const out: RepoSummary[] = [];
  for (const r of recent) {
    const repo = byName.get(r.id.toLowerCase());
    if (repo && !out.includes(repo)) out.push(repo);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Describes a repo's flags for the right-hand column of its row.
 */
function flags(repo: RepoSummary): string {
  return [repo.private ? "Private" : "Public", repo.fork ? "Fork" : "", repo.archived ? "Archived" : ""]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Converts a repo and its match positions into a palette row.
 */
function toItem(providerId: string, repo: RepoSummary, positions: number[][] = [[], []]): ResultItem {
  return {
    id: repo.fullName,
    providerId,
    title: repo.fullName,
    subtitle: repo.description || "No description",
    detail: flags(repo),
    iconUrl: faviconUrl(`https://github.com/${repo.fullName}`),
    titleMatches: positions[0],
    subtitleMatches: repo.description ? positions[1] : [],
    detailMatches: [],
  };
}

/**
 * Creates the provider behind a GitHub command such as /gha: it searches
 * the repos of every org and user the command lists, each with the token
 * saved for it in this command, and offers repo actions in the ⌘K menu.
 */
export function createGithubProvider(cmd: CommandConfig): Provider {
  const owners = cmd.github?.owners ?? [];

  /**
   * Fetches one owner's repos with the token saved for that owner in this
   * command, or explains where to add the missing token.
   */
  function ownerRepos(owner: string, tokens: OwnerTokens): Promise<RepoSummary[]> {
    const token = tokens[owner.toLowerCase()];
    if (!token) {
      return Promise.reject(
        new Error(`/${cmd.prefix} has no GitHub token for “${owner}” on this computer. Add one in ⚙ Settings → Commands.`),
      );
    }
    return getRepos({ id: cmd.id, ...token }, owner);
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
    emptyText: "Repos you open from here will be listed here.",

    /**
     * Fuzzy-searches the command's repos; with nothing typed, lists the ones
     * recently opened through Konkord Commander.
     */
    async search(query, limit) {
      const all = await repos();
      const terms = splitTerms(query);
      if (terms.length === 0) {
        const recent = await loadRecent(REPO_RECENTS);
        return pickRecentRepos(all, recent, Math.min(limit, RECENT_LIMIT)).map((r) => toItem(cmd.id, r));
      }
      return rankRepos(all, terms, limit).map((r) => toItem(cmd.id, r.repo, r.positions));
    },

    /**
     * Opens the repo's page on GitHub and remembers it as recently opened.
     */
    async open(item, mode, ctx) {
      await recordOpen(item.id, REPO_RECENTS);
      await openUrl(`https://github.com/${item.id}`, mode, ctx);
    },

    /**
     * Lists the repo actions for the ⌘K menu.
     */
    async actions(item): Promise<ActionDef[]> {
      const name = item.id;
      return [
        { id: "issues", label: "Open issues", kind: "open" },
        { id: "pulls", label: "Open pull requests", kind: "open" },
        { id: "actions", label: "Open Actions", kind: "open" },
        { id: "cloneSsh", label: "Copy clone URL (SSH)", kind: "copy", text: `git@github.com:${name}.git` },
        { id: "cloneHttps", label: "Copy clone URL (HTTPS)", kind: "copy", text: `https://github.com/${name}.git` },
        { id: "copyUrl", label: "Copy repo URL", kind: "copy", text: `https://github.com/${name}` },
        { id: "copyName", label: "Copy repo name", kind: "copy", text: name },
      ];
    },

    /**
     * Opens one of the repo's tabs (issues, pull requests, Actions), in the
     * tab, new tab or new window the modifier keys asked for.
     */
    async runAction(item, actionId, value, ctx) {
      const path = OPEN_PATHS[actionId];
      if (!path) throw new Error(`Unknown action ${actionId}`);
      await recordOpen(item.id, REPO_RECENTS);
      await openUrl(`https://github.com/${item.id}${path}`, (value as OpenMode | undefined) ?? "current", ctx);
    },
  };
}
