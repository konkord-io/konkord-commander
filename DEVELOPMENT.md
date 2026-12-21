# Developing Konkord Commander

How to build the extension, how it is put together, and how to add to it. The user guide is at [commander.konkord.io](https://commander.konkord.io).

## Build and load

You need Node 20 or later and pnpm. Run every pnpm command from the repository root.

```sh
pnpm install
pnpm dev          # watch build into dist/ with auto-reload
pnpm build        # production build into dist/
pnpm package      # store zip in release/ (never touches dist/)
pnpm test         # unit tests
pnpm test:e2e     # attacks a built extension from a hostile page in headless Chromium
pnpm typecheck
pnpm example-source   # example custom source on http://localhost:8787/konkord, token dev-token
```

Run `pnpm test:e2e` too when a change touches the overlay, the content script, messaging, the manifest or opening links.

Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and pick `dist/`. Do this in every Chrome profile where you want the extension; bookmarks and the recent list are per profile.

### Auto-reload

While `pnpm dev` runs, every source change rebuilds `dist/` and reloads the extension in every profile that has it loaded. It does this over a local WebSocket on `127.0.0.1:35730`; set `KONKORD_RELOAD_PORT` to change the port.

After switching from a production build, press the reload button on the extension card once: production builds contain no reload client. `public/manifest.json` is not watched, so restart `pnpm dev` after editing it. `KONKORD_OUT_DIR` builds somewhere other than `dist/`.

### The website

The site is a [Docusaurus](https://docusaurus.io) project in `website/`, part of the same pnpm workspace.

```sh
pnpm website                                         # live preview on localhost:3000
pnpm --filter konkord-commander-website build        # static site in website/build/
pnpm --filter konkord-commander-website screenshots  # retake the palette screenshots
```

`screenshots` builds the extension into a temporary folder, loads it into Playwright's Chromium with made-up data, and saves the images to `website/static/img/screens/`. Run it after changing how the palette looks.

Pushing changes under `website/` to `main` deploys the site to [commander.konkord.io](https://commander.konkord.io) on GitHub Pages, through `.github/workflows/pages.yml`. **Actions → Website → Run workflow** deploys it by hand.

## How it works

- `src/background/`: the service worker. On the shortcut it injects `content.js` into the active tab through `activeTab`, so no host permissions are needed. On the New Tab page, where injection is forbidden but the tab is empty, it opens `palette.html?mode=tab` in a new tab in its place and closes the New Tab one (loading the page into the New Tab tab itself would leave the keyboard in the address bar), and loads the New Tab page again when that page closes. Where Chrome forbids injection elsewhere (other `chrome://` pages, the Web Store) it opens `palette.html` in a small centered popup window. It also answers `search` and `open` messages.
- `src/content/`: lays a transparent iframe of the extension's own `palette.html` over the page, inside a closed shadow root. The palette runs in that extension-origin frame, so the page can neither style it nor see what you type. `palette.html` is web-accessible with a per-session dynamic URL, so pages cannot load it themselves. Where a page blocks the frame (for example with `Cross-Origin-Embedder-Policy: require-corp`), the content script asks the background for the popup window instead.
- `src/palette/`: the entry for `palette.html`, as the overlay frame, as the New Tab takeover page (overlay look on a branded background, titled "New Tab"; reached with Back or Forward it turns into the New Tab page, so Back from a result returns there) and as the fallback popup window, which closes on blur, like Spotlight.
- `src/ui/`: the shared palette UI and styles.
- `src/background/github/`: the GitHub provider and the per-command, per-owner repo cache.
- `src/background/custom/`: the custom source protocol and provider.
- `src/options/`: the settings page, including the commands editor with its per-org tokens.
- `src/shared/tokens.ts`: the per-command, per-owner token store in `chrome.storage.local`.
- `src/shared/fuzzy.ts`: the scorer. `src/shared/query.ts`: routing by prefix. `src/shared/commands.ts`: the command model, synced in `chrome.storage.sync`.

## Adding a command type

1. Add the type to `COMMAND_TYPES` and its options to `CommandConfig` in `src/shared/commands.ts`, with validation in `validateCommand`.
2. Write a factory that returns a `Provider` (see `src/shared/types.ts`) for one configured command, as `createGithubProvider` does.
3. Map the type to that factory in `toProvider` in `src/background/providers/index.ts`.
4. Add its fields to the command editor in `options.html` and `src/options/commands.ts`.

Providers are rebuilt whenever commands change, so a new command works in the palette without a reload.

Before adding a type for one service, consider a [custom source](website/docs/custom-sources.md): it needs no change to the extension.

## Releasing

[RELEASE.md](RELEASE.md) has the one-time Chrome Web Store setup and the checklist for every release.

In short: work goes on a dev branch named after the release it leads to (`dev-1.4`, `dev-2.0`, …), which has a draft `Release dev-<version>` PR against `main`. Several can be open at once. Feature and fix PRs go against the dev branch with a conventional title (`feat:`, `fix:`) and are squash-merged. At release time the dev branch is merged into `main` with a merge commit. Release Please then keeps a release PR open with the new version and changelog; merging it tags the release and attaches the zip to the GitHub Release. The workflow then waits for approval, uploads the zip to the Chrome Web Store and submits it for review. It goes live when Google approves it.

The store asks for a privacy policy URL: use the website's [Privacy](https://commander.konkord.io/docs/privacy) page.
