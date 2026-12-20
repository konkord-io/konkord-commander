# Changelog

What is new in each version of Konkord Commander.

## [1.2.0](https://github.com/konkord-io/konkord-commander/compare/v1.1.2...v1.2.0) (2026-12-20)


### Features

* picked rows join into one band with a moving dotted outline ([d0fcaa5](https://github.com/konkord-io/konkord-commander/commit/d0fcaa5f3179e6bd103e67be4e375d9e00e73aa7))
* picked rows join into one band with a moving dotted outline ([3a9b877](https://github.com/konkord-io/konkord-commander/commit/3a9b8777b9ac8a5bc7038723fc31a26ba6563ea9))


### Bug Fixes

* hide every javascript: and data: bookmark from search ([9d05ab3](https://github.com/konkord-io/konkord-commander/commit/9d05ab36b54a760819ba93395f53b8a78d5a1202))
* hide every javascript: and data: bookmark from search ([dfa1bb1](https://github.com/konkord-io/konkord-commander/commit/dfa1bb1f529e6516def14538b27da6d32262337f))
* matched letters in results stand out in the accent colour ([54a21c3](https://github.com/konkord-io/konkord-commander/commit/54a21c3f032824f07694ccb3198b28c1a8597941))
* matched letters in results stand out in the accent colour ([12f32fb](https://github.com/konkord-io/konkord-commander/commit/12f32fbb0b3592acce812981edfb9edded15e73a))
* moving back with ⇧↑↓ unpicks rows ([b4b0680](https://github.com/konkord-io/konkord-commander/commit/b4b06800c90a04e3b6cc29711ea72dfe9c211057))
* moving back with ⇧↑↓ unpicks rows ([2901965](https://github.com/konkord-io/konkord-commander/commit/2901965afe130121eff66e0368a62f5e680a6d55))
* palette follows a dark system theme again ([32feb40](https://github.com/konkord-io/konkord-commander/commit/32feb40c5e76146688a47d0be83fca4d02983b82))
* palette follows a dark system theme again ([95d1c1c](https://github.com/konkord-io/konkord-commander/commit/95d1c1ca0fc08d86fba4f6cdc01629f4aeed8f20))
* palette window on chrome:// pages is as tall as the overlay ([c10f153](https://github.com/konkord-io/konkord-commander/commit/c10f153e9cfbabe16c2b61132c55f4f001f6d5f9))
* palette window on chrome:// pages is as tall as the overlay ([e755926](https://github.com/konkord-io/konkord-commander/commit/e755926f88379abd4656f58bac1d3a92302d0005))

## [1.1.2](https://github.com/konkord-io/konkord-commander/compare/v1.1.1...v1.1.2) (2026-12-20)

A security update. Konkord Commander was reviewed for ways a website could spy on you through it, and everything the review found is fixed. The new [Privacy and security](https://commander.konkord.io/docs/privacy) page explains how it keeps you safe, how that is tested, and its limits.

### Bug Fixes

* The palette now runs in its own frame, so the page you are on can't see what you type into it or what it finds.
* Links open only when it is safe: `javascript:` and `data:` links never open, `/history` opens only pages that are still in your history and tells you when one isn't, and the bookmark form won't save `javascript:` or `data:` links.
* Your GitHub token is only ever sent to GitHub's API. Custom sources no longer follow redirects, so their token stays with the address you set up, and you're told to use the source's final address.
* Exported settings files never contain tokens. Add them again after importing on another computer.
* Incognito tabs are left out of `/tabs`, and nothing you open from them is added to Recents.
* The unused "Sign in with GitHub" option and its access to github.com are gone, and the settings recommend a fine-grained, read-only GitHub token.
* If Chrome can't keep the extension's stored data private to the extension, it stops instead of carrying on.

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
