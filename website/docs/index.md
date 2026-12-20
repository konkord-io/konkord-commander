---
slug: /
title: Getting started
sidebar_label: Getting started
---

# Getting started

Konkord Commander is an extension for Chrome, Edge and other Chromium browsers that opens a Finder/Spotlight-style command palette on top of the page you are on. Search your bookmarks, open tabs, history, GitHub repos and your own services, and act on what you find without leaving the keyboard.

## Install

Open [Konkord Commander in the Chrome Web Store](https://chromewebstore.google.com/detail/konkord-commander/hgagoalnpidlmhjikbblhbaoenmllnjf) and choose **Add to Chrome**. It needs Chrome 123 or later.

Pin it to the toolbar from the puzzle-piece menu if you want its icon at hand; the keyboard shortcut works either way.

### Edge and other Chromium browsers

Konkord Commander is tested in Chrome and Edge. In other Chromium browsers, such as Brave, Vivaldi, Opera and Arc, it installs from the Chrome Web Store. Edge asks you to allow extensions from other stores first; Opera needs its **Install Chrome Extensions** add-on. Tab groups, in `/tabs`, work only in browsers that have Chrome-style tab groups. In Edge, change the shortcuts at `edge://extensions/shortcuts`, beside the `chrome://extensions/shortcuts` page.

Want to build it yourself? See [Build and load](development/building.md).

## Open the palette

Press `⌘⇧K` on a Mac or `Ctrl+Shift+K` elsewhere. Clicking the toolbar icon opens it too.

:::tip Pick another key if ⌘⇧K is taken
Chrome gives extension shortcuts to the extension before the page sees them, so `⌘⇧K` opens Konkord Commander everywhere, also on sites that use the key themselves. On github.com, `⌘⇧K` opens GitHub's command palette in command mode; with Konkord Commander installed you get Konkord Commander instead (GitHub's `⌘K` still works). To keep the site's shortcut, choose another key at `chrome://extensions/shortcuts`.
:::

Start typing to search your bookmarks. `↵` opens the selected result, `⌘K` shows what else you can do with it, and `esc` steps back: it first clears what you typed, and closes the palette when there is nothing left to clear. `⌘⇧K` closes it at once.

If you press the shortcut while the cursor is in the address bar or DevTools, the search field shows **Click here to search**. Chrome never lets a page take focus away from its own UI. As soon as the page gets focus back, by a click or the keyboard, the cursor jumps into the search field.

On pages where Chrome does not allow extensions to draw (`chrome://` pages, the New Tab page, the Web Store) the palette opens in a small window in the middle of the screen instead.

## Next steps

- [Using the palette](using-the-palette.md): searching, opening, and managing bookmarks.
- [Commands](commands.md): `/tabs`, `/history`, and your own `/` commands for bookmark folders, GitHub and custom sources.
- [Settings](settings.md): theme, accent colour, density and more.
- [Keyboard shortcuts](shortcuts.md): every key in one place.
