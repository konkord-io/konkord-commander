# Konkord Commander

A Chrome extension that opens a Finder/Spotlight-style command palette on top of any page. Search bookmarks, open tabs, history, GitHub repos and your own services, and act on them without leaving the keyboard. Press `⌘⇧K` (`Ctrl+Shift+K`) to open it.

![Konkord Commander searching bookmarks on top of a web page](website/static/img/screens/hero.png)

Website and docs: [commander.konkord.io](https://commander.konkord.io)

## Documentation

The user guide lives in the documentation site in [`website/`](website/):

- [Getting started](website/docs/index.md)
- [Using the palette](website/docs/using-the-palette.md) and [Favorites](website/docs/favorites.md)
- [Commands](website/docs/commands.md): `/tabs`, `/history`, bookmark folders, [GitHub repos](website/docs/github.md) and [custom sources](website/docs/custom-sources.md)
- [Settings](website/docs/settings.md) and [Keyboard shortcuts](website/docs/shortcuts.md)
- [Privacy](website/docs/privacy.md)
- Development: [How it works](website/docs/development/how-it-works.md) and [Adding a command type](website/docs/development/adding-a-command-type.md)

## Build and load

Run every pnpm command from the repository root.

```sh
pnpm install
pnpm dev          # watch build into dist/ with auto-reload
pnpm build        # production build into dist/
pnpm package      # store zip in release/ (never touches dist/)
pnpm test         # unit tests
pnpm typecheck
pnpm example-source   # example custom source on http://localhost:8787/konkord, token dev-token
```

Open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick `dist/`. See [Build and load](website/docs/development/building.md) for auto-reload and the other options.

## Website

```sh
pnpm website                                         # live preview on localhost:3000
pnpm --filter konkord-commander-website build        # static site in website/build/
pnpm --filter konkord-commander-website screenshots  # retake the palette screenshots
```

Pushes to `main` that change `website/` deploy it to [commander.konkord.io](https://commander.konkord.io) (GitHub Pages, `.github/workflows/pages.yml`).

## Release

See [RELEASE.md](RELEASE.md) for publishing to the Chrome Web Store.

## License

[MIT](LICENSE) © 2026 Jakob Vad Nielsen and contributors.
