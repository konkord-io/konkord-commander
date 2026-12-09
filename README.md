# Konkord Commander

A Chrome extension that opens a Finder/Spotlight-style command palette for fuzzy search in your bookmarks, and in GitHub repos and bookmark folders through your own `/` commands.

## Use

| Key                          | Action                         |
| ---------------------------- | ------------------------------ |
| `⌘⇧K` (`Ctrl+Shift+K`)         | Toggle the palette             |
| `↑` / `↓`, `Ctrl+N` / `Ctrl+P` | Move the selection             |
| `↵`                          | Open in a new tab, or as set in **Open with ↵** |
| `⌘↵` (`Ctrl+↵`)              | Swap: same tab when `↵` opens a new tab, otherwise a new tab |
| `⇧↵`                         | New window, or the same tab when `↵` opens a new window |
| Middle click                 | Open in a new tab              |
| `⌘K` (`Ctrl+K`)              | Actions for the selected bookmark |
| `esc`, click outside         | Close                          |

Before you type, the bookmark search shows an **Actions** group, then your **Recents**. **Add current site as bookmark** opens a form with the page's title as the name, its URL, and the folder you last saved to (the Bookmarks bar the first time); when the page is already bookmarked it reads **Edit bookmark for this page** instead. **Create new bookmark** opens the same form empty. In the form, `tab` moves between Name, URL and Folder, typing in Folder filters your folders and `↑↓` picks one, `↵` saves and `esc` goes back. `https://` is added to a URL without a scheme. In a bookmark-folder command such as `/w` the actions are there too, and new bookmarks start in the command's folder.

In the `⌘K` actions menu you can **Edit bookmark** (the same form: name, URL, and folder to move it), **Copy URL**, or **Delete** it after a confirmation. Type to filter the actions. `esc` goes back one step.

### Favorites

Mark a bookmark, a GitHub repo, an open tab or a history page as a favorite with **Add to favorites** at the top of the `⌘K` menu, or press `⌘⇧S` (Ctrl+Shift+S elsewhere) on the selected row. Press it again to remove it. Favorites get a small star on their icon. Before you type, each search lists its favorites under **Favorites** first (after the bookmark Actions); while you type, matching favorites rank above everything else. Pages are favorites by URL, so a favorite page is starred as a bookmark, a tab and in history alike; repos are favorites by `owner/name`. Favorites sync with your Chrome profile.

Clicking the toolbar icon opens the palette too. Change the shortcut at `chrome://extensions/shortcuts`.

If you press the shortcut while the cursor is in the address bar or DevTools, the search field shows **Click here to search**. Chrome never lets a page take focus away from its own UI. As soon as the page gets focus back, by a click or the keyboard, the cursor jumps into the search field.

Search is fzf-style: every space-separated term must match the title, URL or folder path as a subsequence. Title hits rank highest; word starts, camelCase humps and consecutive characters score extra. Before you type, the Recents group lists the 10 bookmarks you most recently opened through Konkord Commander, topped up with recently added bookmarks. Bookmarklets (`javascript:` URLs) are left out, because MV3 extensions cannot run them.

## Commands

Commands search one source each. You set them up yourself in **Settings → Commands**:

- **GitHub repos**, such as `/gha` for `acme` and `acme-labs`, `/ghk` for `konkord-io`, or `/ghl` for your own user. One command can cover several orgs and users, each searched with its own GitHub token.
- **Bookmark folders**, such as `/w` for your Work folder. Subfolders are included. Results can be a flat list or grouped under a heading per folder.

Two commands are built in and are not listed in Settings:

- **`/tabs`** (`⌘⇧E`, Ctrl+Shift+E elsewhere) lists open tabs grouped by window, this window first, most recently used first, and the tab you are on last. Typing searches all tabs by title and URL. `↵` switches to the tab and brings its window forward. `⌘K` closes the tab, closes the other unpinned tabs in its window, copies its URL, bookmarks it, or moves it to this window.
- **`/history`** (`⌘⇧Y`, Ctrl+Shift+Y elsewhere) lists recently visited pages grouped by day (Today, Yesterday, …). Typing fuzzy-searches the last 30 days by title and URL. `↵` opens like a bookmark. `⌘K` copies the URL, bookmarks the page, or removes it from history.
- **`/about`** shows the logo, version and license, with rows that open the GitHub repository and the MIT License.

Their shortcuts open the palette with the command already filled in; pressing the other one while the palette is open switches to it, and pressing the same one again closes it. Change them at `chrome://extensions/shortcuts`. They need Chrome's `tabs` and `history` permissions.

Each command can also have its own **shortcut**, such as `⌘1`, recorded in its editor. It works while the palette is open and jumps straight to the command, so `⌘⇧K` then `⌘1` starts a `/gha` search. A shortcut needs ⌘, ⌃ or ⌥ plus a letter or digit. Keys the palette or Chrome already uses (⌘K, ⌘T, ⌘W, copy and paste, …) and keys another command has are refused. The `/` list shows each command's shortcut.

Type `/` in the palette to list your commands. Keep typing to filter them, then press `tab` or `↵` to pick one. A query such as `/gha porter` searches straight away. Results with no prefix still come from all bookmarks.

In a GitHub command, `↵` opens the repo page. `⌘K` opens its issues, pull requests or Actions, or copies its SSH or HTTPS clone URL, repo URL or `owner/name`. Before you type, a command lists its orgs and users under **Orgs and users**, then the repos you recently opened through it under **Recently opened**. `↵` on an org or user opens its main page; `⌘K` opens its other pages (orgs: Repositories, Projects, Packages, Teams, People, Security, Insights, Settings; users: Repositories, Projects, Packages, Stars, plus your account Settings when the token is yours). `⌘K` on an org or user → **Refresh repo list** downloads the lists again right away. Repo lists are cached on this computer. Each GitHub command has an **Update repo list** setting (every hour, the default; every day; or every week): once the cached list is older than that, the next search fetches a fresh one in the background. Saving a command clears its cache. Archived repos are left out unless the command has **Include archived repos** turned on.

### GitHub tokens

Each org or user in a GitHub command has its own token, so orgs that need different tokens can still share one command. In the command editor, a new org row starts with the token of the row above it, a checked token is also given to rows that have none yet, and the org suggestions show which orgs each token can see. Tokens are kept in `chrome.storage.local`, which the extension restricts to its own pages and service worker (so the palette script running inside web pages cannot read it), and never synced: the commands sync to your other computers, and there the list in Settings shows which orgs still need a token.

- **Paste a token:** a classic token with the `repo` and `read:org` scopes, or a fine-grained token with read access to repository metadata. For orgs with SAML single sign-on, authorize the token for each org on GitHub. If you don't, the palette shows the link to do it.
- **Sign in with GitHub:** uses GitHub's device flow and appears once `GITHUB_CLIENT_ID` in `src/shared/github-api.ts` is set to the client ID of an OAuth App that has **Enable Device Flow** turned on. The first sign-in asks for access to `github.com`, because the sign-in endpoints don't allow cross-origin calls. The REST API does, so tokens need no extra permission.

### Custom sources

A **Custom source** command searches your own service through a small JSON protocol. Give it the service's address and, if it needs one, a token (sent as a Bearer token, only to that site, and kept on this computer). Saving asks Chrome for access to the site and checks that the source answers. The source can add general actions on top (open a page, copy text, or call the source), group its results, and give each result its own `⌘K` actions. See [docs/custom-source.md](docs/custom-source.md) for the protocol, and run `node examples/custom-source/server.mjs` for a working example.

## Settings

Open the settings with **⚙ Settings** in the palette footer, or right-click the toolbar icon and choose **Options**. They sync with your Chrome profile and apply immediately, even to an open palette.

- **Theme:** System, Light or Dark.
- **Accent colour:** Konkord (the default: the logo's coral, with warm brown dark mode and cream light mode), blue, purple, pink, orange or green, each with its own tinted background, or graphite for neutral grey.
- **Density:** comfortable or compact rows.
- **Blur page** and **Dim page:** blur the page behind the palette (on by default) and choose how dark it gets (60% by default; light mode dims three quarters as much).
- **Transparency:** how much of the page shows through the palette, from 0% (solid) to 60%; 15% by default.
- **Width:** small, normal or wide palette. **Reset to defaults** at the bottom of Appearance puts theme, colour, density, width, blur, dimming and transparency back, after asking. Long folder paths on the right wrap onto two lines and drop the leading "Bookmarks bar" when they still do not fit.
- **Open with ↵:** same tab, new tab (the default) or new window. `⌘↵` and `⇧↵` follow it, and the palette footer shows what each key does.
- **Show details** and **Show info:** hide the line under each title (URL or description) or the info on the right (folder, window, time, Private …) in every list. Hidden text is still searched. Press `⌘.` (Ctrl+. elsewhere) in the palette to cycle title only → title and description → title, description and info → title and info; each press saves the settings.

The **Export/Import** tab saves your settings, commands and favorites to a `.json` file, or loads them from one, for example on another computer. When you have GitHub tokens, **Export…** asks whether to put them in the file; they are stored there as plain text. **Import…** says what the file holds and replaces your settings, commands and favorites after you confirm. Tokens in the file replace yours; without them, the tokens you already have are kept for commands that are in the file.

## Build and load

```sh
pnpm install
pnpm dev          # watch build into dist/ with auto-reload
pnpm build        # production build into dist/
pnpm package      # store zip in release/ (never touches dist/)
pnpm test         # unit tests
pnpm typecheck
```

Open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick `dist/`. Do this in every Chrome profile where you want the extension; bookmarks and the recent list are per profile.

While `pnpm dev` runs, every source change rebuilds `dist/` and reloads the extension in every profile that has it loaded. It does this over a local WebSocket on `127.0.0.1:35730`; set `KONKORD_RELOAD_PORT` to change the port. Press the reload button on the extension card once after switching from a production build, because production builds contain no reload client. Changes to `public/manifest.json` are not watched, so restart `pnpm dev` after editing it. `KONKORD_OUT_DIR` builds somewhere other than `dist/`.

## Release

See [RELEASE.md](RELEASE.md) for publishing to the Chrome Web Store: the one-time store setup and the checklist for every release. In short: raise the version in `package.json` and `public/manifest.json`, run `pnpm package`, and upload `release/konkord-commander-<version>.zip`.

## How it works

- `src/background/`: the service worker. On the shortcut it injects `content.js` into the active tab through `activeTab`, so no host permissions are needed. Where Chrome forbids injection (`chrome://` pages, the New Tab page, the Web Store) it opens `palette.html` in a small centered popup window instead. It also answers `search` and `open` messages.
- `src/content/`: mounts the palette in a closed shadow root so page CSS cannot leak in, and keeps key events from reaching the page's own shortcuts.
- `src/palette/`: the fallback popup-window entry. It closes on blur, like Spotlight.
- `src/ui/`: the shared palette UI and styles. Light and dark follow the system theme.
- `src/background/github/`: the GitHub provider and the per-command, per-owner repo cache.
- `src/options/`: the settings page, including the commands editor with its per-org tokens.
- `src/shared/tokens.ts`: the per-command, per-owner token store in `chrome.storage.local`.
- `src/shared/fuzzy.ts`: the scorer. `src/shared/query.ts`: routing by prefix. `src/shared/commands.ts`: the command model, synced in `chrome.storage.sync`.

## Adding a command type

1. Add the type to `COMMAND_TYPES` and its options to `CommandConfig` in `src/shared/commands.ts`, with validation in `validateCommand`.
2. Write a factory that returns a `Provider` (see `src/shared/types.ts`) for one configured command, as `createGithubProvider` does.
3. Map the type to that factory in `toProvider` in `src/background/providers/index.ts`.
4. Add its fields to the command editor in `options.html` and `src/options/commands.ts`.

Providers are rebuilt whenever commands change, so a new command works in the palette without a reload.

## License

[MIT](LICENSE) © 2026 Konkord Commander contributors.
