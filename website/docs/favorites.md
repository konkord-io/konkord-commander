---
title: Favorites
---

# Favorites

Mark a bookmark, an open tab, a page in `/history`, a GitHub repo or a result of a [custom source](custom-sources.md) as a favorite with **Add to favorites** at the top of the `⌘K` menu, or press `⌘⇧S` (`Ctrl+Shift+S`) on the selected row. Press it again to remove it. In `/history`, `/tabs` and the bookmark searches you can also pick several pages, tabs or bookmarks and add them all from `⌘K`.

Favorites get a small star on their icon. Pages are favorites by URL, so a favorite page is starred everywhere it shows: as a bookmark, an open tab and a history entry. Repos are favorites by `owner/name`. A custom source's results are favorites of that command only, by the result's `id`. Favorites sync with your Chrome profile.

## Before you type

The bookmark search, bookmark folder commands such as `/w`, `/tabs`, GitHub commands and custom sources list favorites under **Favorites**, after their Actions and before **Recents** (`/tabs` has Recents too, of the tabs you switched to):

- The bookmark search lists every page you starred, bookmarked or not, so a starred tab is still there after you close it. Repos and custom source results stay in their own command.
- A bookmark folder command lists its own bookmarks that are favorites.
- `/tabs` lists the open tabs that show a favorite page. They are also listed in their window, so each window still shows all its tabs in the order of the tab bar.
- A GitHub command lists the favorite repos of its orgs and users.
- A custom source lists the results you starred in it, also when the source does not send them right now. Such a result shows with the title and subtitle it had when you starred it, and `↵` opens what it opened then; its own `⌘K` actions come back once the source sends it again.

How many show is set under **Favorites** in [Settings → Palette](settings.md#palette): Off, 3, 5 (the default), 10 or All. When there are more, the group ends with **All favorites**, which says how many more there are. With Off, a single **Favorites** row under **Lists** takes the group's place. Inside a bookmark folder, the list shows just that folder.

While you type, matching favorites rank above everything else. In `/history`, a starred page keeps its place instead, since that list is sorted by time or habit. In a custom source, the starred results rank first, including starred results that match what you typed but that the source did not send.

## All favorites

`↵` or `→` on **All favorites** (or on **Favorites** under **Lists**) opens the whole list, entered like a [folder](using-the-palette.md#folders): **Favorites** becomes a chip in the search field, typing searches only your favorites, and `⌫`, `←` or `esc` take you back. Typing `favorites` (or just `fav`) also finds the **Favorites** row, under **Folders**.

Favorites are listed in your own order. A new favorite goes at the end. In **All favorites**, with nothing typed, `⌥↑` and `⌥↓` (`Alt+↑` and `Alt+↓`) move the selected favorite up or down. The first ones in your order are the ones shown before you type. The order syncs with your Chrome profile and is kept when you export and import your settings.
