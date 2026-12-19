---
title: Commands
---

# Commands

A command searches one source. Type `/` in the palette to list your commands, keep typing to filter them, then press `tab` or `↵` to pick one. A query such as `/gha porter` searches straight away. Results with no prefix still come from all bookmarks. Commands start with `/` unless you [choose another symbol](#command-prefix).

![The / command list](/img/screens/commands.png)

## Built-in commands

These are always there and are not listed in Settings.

### /tabs

`⌘⇧E` (`Ctrl+Shift+E`) lists open tabs grouped by window (**This window**, **Window 2**, … each with its number of tabs), this window first, in the order of the tab bar. Tabs in a Chrome tab group are listed together under the group's name, with a folder in the group's colour; `↵` on the group folds or opens it. Typing searches all tabs by title and URL, keeping matches from one group together. Before you type, tabs that show a [favorite](favorites.md) page are listed under **Favorites** on top, and in their window as well. Under it, **Recents** lists the tabs you switched to, in any window, newest first, each with its window and how long ago (such as **This window · 2 min ago** or **Window 2 · 5 min ago**); the tab you are on and favorite tabs are left out, and they are in their window as well. It is a [setting](settings.md#palette) (**Recents in /tabs**, on by default). `↵` switches to the tab and brings its window forward. `⌘K` closes the tab, closes the other unpinned tabs in its window (it asks first, with how many), copies its URL, bookmarks it, or moves it to this window.

`⌘K` on a tab group's row has the group's own actions: **Switch to the group**, **Move group to a new window**, **Rename group…**, **Ungroup** and **Close group**, which says how many tabs it closes and asks first. They act on every tab in the group, also while a search shows only some of them. Afterwards the list shows the change: an ungrouped group becomes plain tabs, and a closed group is gone.

To act on several tabs at once, pick them with `⇧↑` / `⇧↓`, `⌘`-click (toggles one) or `⇧`-click (picks a range), like pages in [`/history`](#history); picking a tab group's row picks all its tabs that are listed. The footer then shows **↵ / ⌘K Actions for N tabs**: with tabs picked, `↵` opens the actions instead of switching. They are **Move N tabs to this window** (shown when some of them are in another window, and moving only those), **Move N tabs to a new window** (which brings that window forward), **Group N tabs…** (asks for the group's name; leave it empty for a group without one; tabs from several windows are grouped in this window), **Copy N URLs** (one per line), **Add N to favorites** (or **Remove N from favorites** for those that already are) and **Close N tabs**, which asks first. After moving tabs to this window, grouping, changing favorites or closing, the list shows the change and nothing is picked any more; moving them to a new window and copying close the palette. `esc` or typing clears what you picked.

![Open tabs grouped by window](/img/screens/tabs.png)

### /history

`⌘⇧Y` (`Ctrl+Shift+Y`) lists recently visited pages grouped by day (Today, Yesterday, …), each day with its number of pages (**50+** while more load as you scroll, the exact number at the end). Typing searches the last 30 days by title and URL, sorted as set on the [History](settings.md#history) settings page. More rows load as you scroll down: before you type, older days follow the last 30; while typing, matches from older history follow under **Older** once the recent ones run out. `↵` opens like a bookmark. `⌘K` adds the page to [favorites](favorites.md), copies the URL, bookmarks the page, creates a stack from it, hides pages like it, or removes it from history.

To act on several pages at once, pick them with `⇧↑` / `⇧↓`, `⌘`-click (toggles one) or `⇧`-click (picks a range); picking a stack picks all its pages. `⌘K` then removes them all from history (it asks first, since it can't be undone), or adds them to favorites. `esc` or typing clears what you picked. A [stack](settings.md#history) folds similar pages into one row, such as all pull requests of a repo; `↵` on a stack opens it in place.

`⌘K` on a stack has the stack's own actions: **Open all** its pages in new tabs, **Open all in a new window**, **Copy** their URLs (one per line), **Edit this stack** (opens the [History](settings.md#history) settings with this stack marked) and **Remove all** its pages from history, which asks first. Opening more than 15 pages asks first too. While you type, a stack holds only its matching pages, and its actions act on those. A stack row carries up to 200 pages; for a bigger one, the actions say "the first 200".

To keep pages out of `/history` altogether, add exclude filters on the same settings page.

### /settings

Lists the settings pages (Appearance, Palette, Commands, Keyboard, Export/Import, History); `↵` opens the settings on the chosen one. Type to find single settings by name, where they live or what they do: `/settings glow` lists **Glow** under **Settings**, with **Appearance › More appearance** under it, and pages whose name matches follow under **Pages**. `↵` on a setting opens its page, unfolds the section it is in, scrolls to it and marks it for a moment. These rows have no `⌘K` actions. **Settings** in the gear menu (`⇧⌘;`, `Ctrl+Shift+;`) opens them from anywhere in the palette.

### /keys

Lists every keyboard shortcut, grouped by where it works: stacks and tab groups, results, everywhere, the command list, actions and forms. Type to find one by what it does or by its keys. Shortcuts Chrome holds, such as the one that opens the palette, are shown as Chrome has them, and each of your commands with its own shortcut is listed too.

`⌘I` (`Ctrl+I`), or **Keyboard shortcuts** in the gear menu, opens `/keys` from anywhere, with the shortcuts for what you were doing first. `esc` takes you back.

### /about

Shows the logo, version and license, with rows that open the manual, the changelog, GitHub Discussions for feedback, the GitHub repository and the MIT License.

The `/tabs` and `/history` shortcuts open the palette with the command already filled in. Pressing the other one while the palette is open switches to it, and pressing the same one again closes it. Change them at `chrome://extensions/shortcuts`.

## Your own commands

Set them up in **Settings → Commands**. The tab lists your commands, with anything that still needs doing in red, and the built-in ones with their shortcuts. **+ Add command** first asks what the command should search, then shows only what that source needs: which accounts, folders or address, then the keyword and name, with an example of what to type in the palette. The keyword and name are suggested from the first account, folder or service. The shortcut and the source's other choices are under **More options**.

- **Bookmark folders**, such as `/w` for your Work folder. Subfolders are included. The command starts inside its folder: the Actions, the [favorites](favorites.md) and recents from that folder, then what the folder holds. You enter subfolders and search them like [anywhere else](using-the-palette.md#folders), with their chips after the command (`/w` **Acme Platform** `›`), and `⌫` goes back up, but never above the command's folder. A command with several folders starts with a list of them. You can [pick several bookmarks](using-the-palette.md#pick-several-bookmarks) and open, move, copy, favorite or delete them together.
- **[GitHub repos](github.md)**, such as `/gha` for `acme` and `acme-labs`, or `/ghl` for your own user. One command can cover several orgs and users, each with its own token. You can [enter an org or user](github.md#orgs-and-users) to see only its repos.
- **[Custom sources](custom-sources.md)**: your own service, through a small JSON protocol.

## Command shortcuts

Each command can have its own shortcut, such as `⌘1`, recorded under **More options** in its editor. It works while the palette is open and jumps straight to the command, so `⌘⇧K` then `⌘1` starts a `/gha` search.

A shortcut needs ⌘, ⌃ or ⌥ plus a letter or digit. Keys the palette or Chrome already uses (the palette keys set in [Settings → Keyboard](settings.md#keyboard), ⌘T, ⌘W, copy and paste, …) and keys another command has are refused. The `/` list shows each command's shortcut.

## Command prefix

Commands start with `/` by default. To use another symbol, pick it under **Command prefix** in **Settings → Commands**: `/`, `>`, `:`, `;` or `!`. With `>`, you type `>history` and `>gha porter`, and `>` alone lists your commands. The palette and the settings page then write every command with that symbol, and text that starts with `/` is searched like any other.
