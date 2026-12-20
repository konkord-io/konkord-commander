# Changelog

What is new in each version of Konkord Commander.

## [1.1.2](https://github.com/konkord-io/konkord-commander/compare/v1.1.1...v1.1.2) (2026-12-20)


### Bug Fixes

* keep typed palette text out of the page ([7a8e78b](https://github.com/konkord-io/konkord-commander/commit/7a8e78bb74daeec70404f484936a7112090df76d))
* leave incognito tabs out of /tabs and Recents ([bc6e254](https://github.com/konkord-io/konkord-commander/commit/bc6e254d8388ddb1e5d803604181f0840c671287))
* never follow a redirect from a custom source ([10c72a6](https://github.com/konkord-io/konkord-commander/commit/10c72a6c86e21726df19e19560cbc967fb445c4c))
* never put tokens in exported settings files ([c89d634](https://github.com/konkord-io/konkord-commander/commit/c89d63422ad185a96d7b878cb72a638d4ea3d0f2))
* no white flash when the palette opens ([0182d3c](https://github.com/konkord-io/konkord-commander/commit/0182d3c85cbf383b9b596981af7aa4b72cb4a6e8))
* only send the GitHub token to api.github.com ([46cceff](https://github.com/konkord-io/konkord-commander/commit/46cceff9aa429c54c26bd5d9a871eaed3d047175))
* open links only from trusted sources and schemes ([c8d6f71](https://github.com/konkord-io/konkord-commander/commit/c8d6f71c3ce1cf15cff85a0122f5a39ae8bcfb13))
* refuse requests when the storage lock could not be set ([e652911](https://github.com/konkord-io/konkord-commander/commit/e652911e3f4a03f0716f60c01779a17d48d6c358))
* remove the unused GitHub device sign-in ([57d21ee](https://github.com/konkord-io/konkord-commander/commit/57d21eea3c05cc51ca96f2e44c8c19d6100224d9))
* security hardening from the extension review ([bf0f110](https://github.com/konkord-io/konkord-commander/commit/bf0f110687025af166b9359ecf4c4b0a3daddd27))
* settings no longer suggest a classic GitHub token ([0b01198](https://github.com/konkord-io/konkord-commander/commit/0b01198f676dde3e71129b71fb47e2726cfa7bf9))
* the bookmark form refuses javascript: and data: links ([47e9670](https://github.com/konkord-io/konkord-commander/commit/47e9670ef0307ed0083bd7e2e3046084d6c70e81))
* the palette shows why a history page did not open ([83d9528](https://github.com/konkord-io/konkord-commander/commit/83d952810640d69c4a77a5020cc817a89763e787))

## [1.1.1](https://github.com/konkord-io/konkord-commander/compare/v1.1.0...v1.1.1) (2026-12-20)

A privacy fix.

### Bug Fixes

* Websites can no longer find out which sites you have visited, or that Konkord Commander is installed, by loading its site icons. The icons in the palette now come from the extension itself. ([2de84bd](https://github.com/konkord-io/konkord-commander/commit/2de84bdb482cc7117fb20ffa829eefa429798e67))

## [1.1.0](https://github.com/konkord-io/konkord-commander/compare/v1.0.0...v1.1.0) (2026-12-20)

A big update: your own services as `/` commands, favorites and recents everywhere, history stacks, picking several things at once, actions on folders, tab groups and stacks, a new look with accent colour pairs, and a settings page you can search. It also works in Edge and other Chromium browsers.

### Features

**Before you type**

* Favorites: ⌘⇧S stars a bookmark, tab, history page, repo or result, and your favorites are there before you type, synced with your Chrome profile.
* Favorites and Recents before you type in every search: bookmarks, `/tabs`, GitHub and your own services.
* Choose how many favorites and recents to show (Off, 3, 5, 10 or All) under Settings → Palette, with All favorites and All recents rows, and put your favorites in your own order with ⌥↑ / ⌥↓.
* Every group header shows how many rows it holds in a small round badge.

**Bookmarks**

* Browse into bookmark folders, and see matching folders while you type. ⌫ and ← go up a level, and ⌥→ or ⌘K → Go to folder jumps to a bookmark's folder.
* Add the current page, create or edit a bookmark in one form, with the folder picked from a list.
* ⌘K on a folder: open all its bookmarks, add a bookmark there, rename or delete it.

**Tabs and history**

* `/tabs` lists tabs in tab bar order, with Chrome tab groups in their colour, and a Recents group of the tabs you switched to in any window (it can be turned off).
* ⌘K on a tab group: switch to it, move it to a new window, rename, ungroup or close it.
* History stacks: name a start of an address or a pattern, and `/history` folds the matching pages into one row, per day, or one stack per repo or pipeline. Open a stack in place, or open all its pages at once.
* Hide pages like this: leave pages out of `/history` with a pattern, shown live before you save.
* Choose how `/history` sorts what you type for, and scroll for more: history loads as you go, up to 30 days back.

**Pick several**

* Pick several bookmarks, folders, tabs or history pages with ⇧↑↓, ⌘-click or ⇧-click, then open, move, group, copy, favorite, close or delete them together.
* Anything that can't easily be undone asks first, in a row right under the action: ↵ for yes, esc for no.

**Your own services and GitHub**

* Your own services: point a `/` command at any service that speaks a small JSON protocol and search it from the palette, with grouped results and actions to open, copy or call. The command editor's Check button tests the address before you save. See the protocol in the docs.
* Step into a GitHub org or user to see its repos, most recently pushed first, and search only there.
* Recent repos say when you opened them, such as "Opened 5 min ago".

**Look and settings**

* New logo.
* Accents are now colour pairs, a background and a highlight: Graphite (the new default), Konkord, Ocean, Forest, Dusk, Wine and Nordic, in light and dark. Accents chosen before move to the closest pair.
* A soft glow in the accent's highlight colour behind the palette, with Glow, Dim page, Blur and Transparency settings.
* A new settings page with a sidebar and a search, and `/settings` in the palette finds a single setting by name.
* A gear menu (⌘B) with the version, feedback, the manual, the changelog, row style, width and shortcuts. `/keys` (⌘I) lists every shortcut, and the palette's own keys can be changed under Settings → Keyboard, on any keyboard layout.
* Export your settings, commands and favorites to a file and import them on another computer.
* Commands are added step by step in Settings, and the `/` that starts them can be changed to `>`, `:`, `;` or `!`.
* Search matches each word as you type it, and capitals as word starts (BFE finds Blender Fusion Elite).

### Bug Fixes

* Search no longer pieces a word together from letters in the middle of other words.
* More space under the reachable accounts line in GitHub commands ([480afaa](https://github.com/konkord-io/konkord-commander/commit/480afaa0532fce802c0c33c59b1594d72eddc9bc)).

## 1.0.0 — 2026-12-09

The first release: search bookmarks, open tabs and history from one palette, add your own `/` commands for bookmark folders, GitHub and other services, and act on results with `⌘K`.
