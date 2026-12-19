---
title: GitHub repos
---

# GitHub repos

A GitHub command searches the repositories of one or more orgs and users, such as `/gha` for `acme` and `acme-labs`.

## Search and open

`↵` opens the repo page. `⌘K` opens its issues, pull requests or Actions, or copies its SSH or HTTPS clone URL, repo URL or `owner/name`.

Before you type, a command lists your favorite repos under **Favorites**, then the repos you recently opened through it under **Recents** (only repos you opened; a favorite is not repeated there), then its orgs and users under **Orgs and users**. How many favorites and recents show is set in [Settings → Palette](settings.md#palette), with **All favorites** and **All recents** for the rest.

Typing searches every repo of the command's orgs and users, and more load as you scroll. Your favorite repos rank first. Orgs and users whose name matches come first, under **Orgs and users**, with the repos below them under **Repos**.

## Orgs and users

An org or user row ends with `›` and says what it is and, once its repo list is cached, how many repos it has: **Organization · 80 repos** or **User · 2 repos**.

- `↵`, or `→` with the cursor at the end of the search text, shows its repos, entered like a [folder](using-the-palette.md#folders). The org becomes a chip in the search field (`/gha` **acme** `›`) and its repos are listed most recently pushed first. More load as you scroll.
- Typing inside an org searches only its repos, shown without the `owner/` part.
- When its repos aren't downloaded yet, it shows **Loading acme's repos…** until they arrive.
- `⌫` with nothing typed, `←` with the cursor at the start, or `esc` go back up to all repos, with the org still selected. With text typed, `esc` clears it first.
- `⌘↵` (`Ctrl+↵`) opens the org or user on GitHub.
- `⌘K` lists its pages: **Open on GitHub** first, then:
  - **Orgs:** Repositories, Projects, Packages, Teams, People, Security, Insights, Settings.
  - **Users:** Repositories, Projects, Packages, Stars, plus your account Settings when the token is yours.

  **Copy URL** and **Refresh repo list for /gha** (with your command's own keyword) come last.

A recent repo that isn't in the cached repo list yet shows when you opened it, such as **Opened 5 min ago**, until the list loads and its description takes its place.

Showing an org's repos doesn't add anything to **Recents**. Only repos you open are listed there.

## Repo lists

Repo lists are cached on this computer. Each GitHub command has a **Refresh repo list** setting under **More options**: every hour (the default), every day, or every week. Once the cached list is older than that, the next search fetches a fresh one in the background. `⌘K` on an org or user → **Refresh repo list for /gha** downloads the lists again right away. Saving a command clears its cache.

Archived repos are left out unless the command has **Include archived repos** turned on.

## Tokens

Each org or user in a GitHub command has its own token, so orgs that need different tokens can still share one command. In the command editor, an org or user you add starts with the token of the one above it, a checked token is also given to those that have none yet, and the suggestions under **Add an org or user** show which other orgs a token can see.

- **Connect:** opens two steps. **Create a token on GitHub** opens GitHub's new fine-grained token page with the org, read access to repository metadata and a one-year lifetime filled in; choose **All repositories** and generate it. Then paste it and press **Check**.
- **Paste a token:** a classic token with the `repo` and `read:org` scopes, or a fine-grained token with read access to repository metadata. For orgs with SAML single sign-on, authorize the token for each org on GitHub. If you don't, the palette shows the link to do it.
- **Sign in with GitHub:** uses GitHub's device flow, once the extension is built with the client ID of an OAuth App that has **Enable Device Flow** turned on. The first sign-in asks for access to `github.com`, because the sign-in endpoints don't allow cross-origin calls.

Tokens are kept in the extension's local storage, which only the extension's own pages and service worker can read; the palette script running inside web pages cannot. They are never synced: your commands sync to your other computers, and there the list in Settings shows which orgs still need a token. Tokens are sent only to GitHub's API.
