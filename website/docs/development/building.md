---
title: Build and load
---

# Build and load

You need Node 20 or later and pnpm. Run every pnpm command from the repository root.

```sh
pnpm install
pnpm dev          # watch build into dist/ with auto-reload
pnpm build        # production build into dist/
pnpm package      # store zip in release/ (never touches dist/)
pnpm test         # unit tests
pnpm typecheck
```

Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and pick `dist/`. Do this in every Chrome profile where you want the extension; bookmarks and the recent list are per profile.

## Auto-reload

While `pnpm dev` runs, every source change rebuilds `dist/` and reloads the extension in every profile that has it loaded. It does this over a local WebSocket on `127.0.0.1:35730`; set `KONKORD_RELOAD_PORT` to change the port.

Press the reload button on the extension card once after switching from a production build, because production builds contain no reload client. Changes to `public/manifest.json` are not watched, so restart `pnpm dev` after editing it. `KONKORD_OUT_DIR` builds somewhere other than `dist/`.

## This website

The site is a [Docusaurus](https://docusaurus.io) project in `website/`, part of the same pnpm workspace.

```sh
pnpm --filter konkord-commander-website start        # live preview on localhost:3000
pnpm --filter konkord-commander-website build        # static site in website/build/
pnpm --filter konkord-commander-website screenshots  # retake the palette screenshots
```

`screenshots` builds the extension into a temporary folder, loads it into Playwright's Chromium with made-up data, and saves the images to `website/static/img/screens/`. Run it after changing how the palette looks.

Pushing changes under `website/` to `main` deploys the site to [commander.konkord.io](https://commander.konkord.io) on GitHub Pages, through `.github/workflows/pages.yml`. **Actions → Website → Run workflow** deploys it by hand.
