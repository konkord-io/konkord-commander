# Konkord Commander

A Chrome extension that opens a Finder/Spotlight-style command palette for fuzzy bookmark search.

## Use

| Key                          | Action                         |
| ---------------------------- | ------------------------------ |
| `⌘⇧K` (`Ctrl+Shift+K`)         | Toggle the palette             |
| `↑` / `↓`, `Ctrl+N` / `Ctrl+P` | Move the selection             |
| `↵`                          | Open in the current tab        |
| `⌘↵` (`Ctrl+↵`), middle click  | Open in a new tab              |
| `⇧↵`                         | Open in a new window           |
| `⌘K` (`Ctrl+K`)              | Actions for the selected bookmark |
| `esc`, click outside         | Close                          |

In the `⌘K` actions menu you can **Rename** a bookmark, **Edit URL** (`https://` is added if you leave it out), **Copy URL**, or **Delete** it after a confirmation. Type to filter the actions. `esc` goes back one step.

Clicking the toolbar icon opens the palette too. Change the shortcut at `chrome://extensions/shortcuts`.

If you press the shortcut while the cursor is in the address bar or DevTools, the search field shows **Click here to search**. Chrome never lets a page take focus away from its own UI. As soon as the page gets focus back, by a click or the keyboard, the cursor jumps into the search field.

Search is fzf-style: every space-separated term must match the title, URL or folder path as a subsequence. Title hits rank highest; word starts, camelCase humps and consecutive characters score extra. Before you type, Konkord Commander lists the 10 bookmarks you most recently opened through it, topped up with recently added bookmarks. Bookmarklets (`javascript:` URLs) are left out, because MV3 extensions cannot run them.

## Settings

Open the settings with **⚙ Settings** in the palette footer, or right-click the toolbar icon and choose **Options**. They sync with your Chrome profile and apply immediately, even to an open palette.

- **Theme:** System, Light or Dark.
- **Accent colour:** blue, purple, pink, orange, green or graphite.
- **Density:** comfortable or compact rows.
- **Show URL** and **Show bookmark folder:** hide either one in the results. Hidden fields are still searched.

## Build and load

```sh
pnpm install
pnpm dev          # watch build into dist/ with auto-reload
pnpm build        # production build into dist/
pnpm test         # unit tests
pnpm typecheck
```

Open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick `dist/`. Do this in every Chrome profile where you want the extension; bookmarks and the recent list are per profile.

While `pnpm dev` runs, every source change rebuilds `dist/` and reloads the extension in every profile that has it loaded. It does this over a local WebSocket on `127.0.0.1:35730`; set `KONKORD_RELOAD_PORT` to change the port. Press the reload button on the extension card once after switching from a production build, because production builds contain no reload client. Changes to `public/manifest.json` are not watched, so restart `pnpm dev` after editing it. `KONKORD_OUT_DIR` builds somewhere other than `dist/`.

## How it works

- `src/background/`: the service worker. On the shortcut it injects `content.js` into the active tab through `activeTab`, so no host permissions are needed. Where Chrome forbids injection (`chrome://` pages, the New Tab page, the Web Store) it opens `palette.html` in a small centered popup window instead. It also answers `search` and `open` messages.
- `src/content/`: mounts the palette in a closed shadow root so page CSS cannot leak in, and keeps key events from reaching the page's own shortcuts.
- `src/palette/`: the fallback popup-window entry. It closes on blur, like Spotlight.
- `src/ui/`: the shared palette UI and styles. Light and dark follow the system theme.
- `src/shared/fuzzy.ts`: the scorer. `src/shared/query.ts`: routing by prefix.

## Adding a search source

Implement `Provider` from `src/shared/types.ts` and add it to `providers` in `src/background/providers/index.ts`:

```ts
export const githubProvider: Provider = {
  id: "github",
  label: "GitHub",
  prefix: "gh",
  placeholder: "Search GitHub repos",
  async search(query, limit) { /* return ResultItem[] */ },
  async open(item, mode, ctx) { /* e.g. openUrl(url, mode, ctx) */ },
};
```

Typing `/gh repo-` sends `repo-` to that provider. Text without a known prefix goes to bookmarks.
