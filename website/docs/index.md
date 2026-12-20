---
slug: /
title: Getting started
sidebar_label: Getting started
---

# Getting started

Konkord Commander is an extension for Chrome, Edge and other Chromium browsers that opens a Finder/Spotlight-style command palette on top of the page you are on. Search your bookmarks, open tabs, history, GitHub repos and your own services, and act on what you find without leaving the keyboard.

## Install

Open [Konkord Commander in the Chrome Web Store](https://chromewebstore.google.com/detail/konkord-commander/hgagoalnpidlmhjikbblhbaoenmllnjf) and choose **Add to Chrome**. It needs Chrome 123 or later.

You can pin it to the toolbar from the puzzle-piece menu; the keyboard shortcut works either way.

### Edge and other Chromium browsers

Konkord Commander is tested in Chrome and Edge. Other Chromium browsers, such as Brave, Vivaldi, Opera and Arc, install it from the Chrome Web Store. Edge asks you to allow extensions from other stores first; Opera needs its **Install Chrome Extensions** add-on. Tab groups in `/tabs` work only in browsers with Chrome-style tab groups. In Edge, change the shortcuts at `edge://extensions/shortcuts` instead of `chrome://extensions/shortcuts`.

Want to build it yourself? See [DEVELOPMENT.md](https://github.com/konkord-io/konkord-commander/blob/main/DEVELOPMENT.md).

## Open the palette

Press `⌘⇧K` on a Mac or `Ctrl+Shift+K` elsewhere. Clicking the toolbar icon opens it too.

:::tip Pick another key if ⌘⇧K is taken
Chrome gives extension shortcuts to the extension before the page sees them, so `⌘⇧K` opens Konkord Commander everywhere, also on sites that use the key. On github.com, `⌘⇧K` would open GitHub's command palette in command mode; with Konkord Commander installed you get Konkord Commander instead (GitHub's `⌘K` still works). To keep the site's shortcut, choose another key at `chrome://extensions/shortcuts`.
:::

Start typing to search your bookmarks. `↵` opens the selected result, `⌘K` shows what else you can do with it, and `esc` [steps back](using-the-palette.md#step-back-with-esc), clearing what you typed before it closes the palette.

If you press the shortcut while the cursor is in the address bar or DevTools, the search field shows **Click here to search**, because Chrome never lets a page take focus from its own UI. As soon as the page gets focus back, by a click or the keyboard, the cursor jumps into the search field.

On the New Tab page, where Chrome does not allow extensions to draw, the empty tab shows the palette itself, looking just like it does on a page. Esc takes you back to the New Tab page, and a result opens right there in that tab. On other pages Chrome keeps to itself (`chrome://` pages, the Web Store) the palette opens in its own window instead, placed and sized like the palette on a page.

## Next steps

- [Using the palette](using-the-palette.md): searching, opening, and managing bookmarks.
- [Commands](commands.md): `/tabs`, `/history`, and your own `/` commands for bookmark folders, GitHub and custom sources.
- [Settings](settings.md): theme, accent colour, density and more.
- [Keyboard shortcuts](shortcuts.md): every key in one place.
