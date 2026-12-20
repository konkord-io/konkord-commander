---
title: How it works
---

# How it works

- `src/background/`: the service worker. On the shortcut it injects `content.js` into the active tab through `activeTab`, so no host permissions are needed. Where Chrome forbids injection (`chrome://` pages, the New Tab page, the Web Store) it opens `palette.html` in a small centered popup window instead. It also answers `search` and `open` messages.
- `src/content/`: lays a transparent iframe of the extension's own `palette.html` over the page, inside a closed shadow root. The palette runs in that extension-origin frame, so the page can neither style it nor see what you type. `palette.html` is web-accessible with a per-session dynamic URL, so pages cannot load it themselves. Where a page blocks the frame (for example with `Cross-Origin-Embedder-Policy: require-corp`), the content script asks the background for the popup window instead.
- `src/palette/`: the entry for `palette.html`, both as the overlay frame and as the fallback popup window, which closes on blur, like Spotlight.
- `src/ui/`: the shared palette UI and styles.
- `src/background/github/`: the GitHub provider and the per-command, per-owner repo cache.
- `src/background/custom/`: the custom source protocol and provider.
- `src/options/`: the settings page, including the commands editor with its per-org tokens.
- `src/shared/tokens.ts`: the per-command, per-owner token store in `chrome.storage.local`.
- `src/shared/fuzzy.ts`: the scorer. `src/shared/query.ts`: routing by prefix. `src/shared/commands.ts`: the command model, synced in `chrome.storage.sync`.
