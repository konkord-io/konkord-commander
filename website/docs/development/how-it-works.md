---
title: How it works
---

# How it works

- `src/background/`: the service worker. On the shortcut it injects `content.js` into the active tab through `activeTab`, so no host permissions are needed. Where Chrome forbids injection (`chrome://` pages, the New Tab page, the Web Store) it opens `palette.html` in a small centered popup window instead. It also answers `search` and `open` messages.
- `src/content/`: mounts the palette in a closed shadow root so page CSS cannot leak in, and keeps key events from reaching the page's own shortcuts.
- `src/palette/`: the fallback popup-window entry. It closes on blur, like Spotlight.
- `src/ui/`: the shared palette UI and styles.
- `src/background/github/`: the GitHub provider and the per-command, per-owner repo cache.
- `src/background/custom/`: the custom source protocol and provider.
- `src/options/`: the settings page, including the commands editor with its per-org tokens.
- `src/shared/tokens.ts`: the per-command, per-owner token store in `chrome.storage.local`.
- `src/shared/fuzzy.ts`: the scorer. `src/shared/query.ts`: routing by prefix. `src/shared/commands.ts`: the command model, synced in `chrome.storage.sync`.
