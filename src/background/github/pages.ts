import type { OwnerType } from "../../shared/github-api";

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
      { id: "repositories", label: "Repositories", url: `https://github.com/orgs/${o}/repositories` },
      { id: "projects", label: "Projects", url: `https://github.com/orgs/${o}/projects` },
      { id: "packages", label: "Packages", url: `https://github.com/orgs/${o}/packages` },
      { id: "teams", label: "Teams", url: `https://github.com/orgs/${o}/teams` },
      { id: "people", label: "People", url: `https://github.com/orgs/${o}/people` },
      { id: "security", label: "Security", url: `https://github.com/orgs/${o}/security` },
      { id: "insights", label: "Insights", url: `https://github.com/orgs/${o}/insights` },
      { id: "settings", label: "Settings", url: `https://github.com/organizations/${o}/settings/profile` },
    ];
  }
  const pages: OwnerPage[] = [
    { id: "repositories", label: "Repositories", url: `https://github.com/${o}?tab=repositories` },
    { id: "projects", label: "Projects", url: `https://github.com/${o}?tab=projects` },
    { id: "packages", label: "Packages", url: `https://github.com/${o}?tab=packages` },
    { id: "stars", label: "Stars", url: `https://github.com/${o}?tab=stars` },
  ];
  if (isViewer) pages.push({ id: "settings", label: "Settings (your account)", url: "https://github.com/settings/profile" });
  return pages;
}
