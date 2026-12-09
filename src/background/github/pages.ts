import type { OwnerType } from "../../shared/github-api";

const GITHUB_URL = "https://github.com";

/**
 * Builds the github.com URL of a repo ("owner/name"), optionally followed by
 * a path or suffix such as "/issues" or ".git".
 */
export function repoUrl(fullName: string, path = ""): string {
  return `${GITHUB_URL}/${fullName}${path}`;
}

/**
 * Builds the github.com URL of an org or user's profile page.
 */
export function ownerUrl(owner: string): string {
  return `${GITHUB_URL}/${encodeURIComponent(owner)}`;
}

export interface OwnerPage {
  id: string;
  label: string;
  url: string;
}

/**
 * Lists the top-level GitHub pages of an org or user, in the order GitHub
 * shows its tabs. Orgs get their own Settings page; users have none, so the
 * account Settings page is offered only when the row's token belongs to
 * that user (isViewer).
 */
export function ownerPages(owner: string, type: OwnerType, isViewer: boolean): OwnerPage[] {
  const o = encodeURIComponent(owner);
  if (type === "Organization") {
    return [
      { id: "repositories", label: "Repositories", url: `${GITHUB_URL}/orgs/${o}/repositories` },
      { id: "projects", label: "Projects", url: `${GITHUB_URL}/orgs/${o}/projects` },
      { id: "packages", label: "Packages", url: `${GITHUB_URL}/orgs/${o}/packages` },
      { id: "teams", label: "Teams", url: `${GITHUB_URL}/orgs/${o}/teams` },
      { id: "people", label: "People", url: `${GITHUB_URL}/orgs/${o}/people` },
      { id: "security", label: "Security", url: `${GITHUB_URL}/orgs/${o}/security` },
      { id: "insights", label: "Insights", url: `${GITHUB_URL}/orgs/${o}/insights` },
      { id: "settings", label: "Settings", url: `${GITHUB_URL}/organizations/${o}/settings/profile` },
    ];
  }
  const pages: OwnerPage[] = [
    { id: "repositories", label: "Repositories", url: `${ownerUrl(owner)}?tab=repositories` },
    { id: "projects", label: "Projects", url: `${ownerUrl(owner)}?tab=projects` },
    { id: "packages", label: "Packages", url: `${ownerUrl(owner)}?tab=packages` },
    { id: "stars", label: "Stars", url: `${ownerUrl(owner)}?tab=stars` },
  ];
  if (isViewer) pages.push({ id: "settings", label: "Settings (your account)", url: `${GITHUB_URL}/settings/profile` });
  return pages;
}
