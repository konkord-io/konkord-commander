---
title: Using the palette
---

# Using the palette

`⌘⇧K` (`Ctrl+Shift+K`) opens the palette on top of any page. It starts in your bookmarks, since most searches begin there. Type a few letters and press `↵`.

Everything else is a keystroke or two away:

- **Open tabs:** `/tabs`, or `⌘⇧E` (`Ctrl+Shift+E`) from anywhere in Chrome, lists your tabs by window. Switch to one, or pick several to move, group or close.
- **History:** `/history`, or `⌘⇧Y` (`Ctrl+Shift+Y`), searches the pages you visited, with repeated pages such as build runs or docs folded into [stacks](settings.md#history).
- **More commands:** type `/` to list them: [GitHub repos](github.md) across your orgs, [your own services](custom-sources.md), and [bookmark folders](commands.md#your-own-commands) as commands of their own, such as `/w` for your Work folder.
- **Actions:** `⌘K` (`Ctrl+K`) on any result shows what you can do with it, such as edit, copy, move or close.

The rest of this page covers what works the same everywhere, shown with the bookmarks: searching, folders, picking several rows, opening and the `⌘K` actions. [Commands](commands.md) covers each command.

![The palette searching bookmarks](/img/screens/search.png)

## Search bookmarks

Every word you type must appear in the title, URL or folder path, in any order, and capitals match word starts: `BFE` finds **B**lender **F**usion **E**lite. Small typos still find it. [Search](search.md) has tips for finding things fast.

Matching [favorites](favorites.md) come first, under **Favorites**, since they are the pages you use most. Matching folders follow, under **Folders**, so typing `prod` puts your Prod folder a key or two away. Typing `favorites` or `recents`, or the start of them such as `fav`, puts the **Favorites** or **Recents** list there too. The other matching bookmarks follow under **Bookmarks**. Starred pages that are not bookmarked are searched as well. Bookmarklets (`javascript:` URLs) are left out, because Chrome extensions cannot run them.

When there are more results than fit, more load as you scroll down or move the selection near the end, with **Loading more…** at the bottom. This is the same in every command.

## Before you type

With five favorites and a few opened bookmarks, the first screen of the bookmark search reads, top to bottom:

1. **Actions**: **Add current site as bookmark** and **Create new bookmark**.
2. **Favorites** 5: every page you starred, in your order.
3. **Recents** 3: the bookmarks you most recently opened through Konkord Commander, newest first, without the favorites among them. It appears once you have opened one from here.
4. **Lists**: only for a list set to Off, such as a single **Recents** row.
5. Your bookmarks as Chrome's bookmarks bar shows them: its folders, then its bookmarks, then **Other bookmarks** (and **Mobile bookmarks**) when it holds anything.

![The first screen of the bookmark search](/img/screens/favorites.png)

[Settings → Palette](settings.md#palette) sets how many favorites and recents show. When there are more, the group ends with **All favorites** or **All recents**, which says how many more there are and opens the whole list. A list set to Off shows as a single **Favorites** or **Recents** row under **Lists**, also while the list is empty. These rows are entered like a [folder](#folders).

Bookmark folder commands, `/tabs`, GitHub commands and [custom sources](custom-sources.md) show their [favorites](favorites.md#before-you-type) and recents the same way.

## Group headers and their counts

Every group header, such as **Favorites**, **Today** or **This window**, ends with a round badge with the number of rows in the group, except **Actions**. A stack or a tab group counts the pages or tabs inside it, and a group that shows only part of its rows, such as five of seven favorites, counts all of them. While more rows load as you scroll, as in [`/history`](commands.md#history), the badge shows the number loaded so far with a plus, such as **50+**, and the exact number once the end is reached.

## Folders

A folder row has a folder icon, says how many bookmarks and folders it holds, and ends with `›`. `↵`, or `→` with the cursor at the end of the search text, enters it: the folder's name becomes a chip in the search field, and the list shows what the folder holds, folders first, then bookmarks, in Chrome's order. Each level deeper adds a chip. In a folder command such as `/w`, the chips come after the command: `/w` **Acme Platform** `›`.

Typing inside a folder searches it and everything below it, with matching favorites first, then matching folders. The path on the right of each row starts below the folder you are in.

`⌫` with nothing typed, or `←` with the cursor at the start, goes up one level, with the folder you left selected. `esc` clears what you typed; with nothing typed, it goes straight back to the top, with the folder you were in selected there.

The **Favorites** and **Recents** lists are entered the same way: the list's name becomes the chip, the placeholder says **Search in Favorites**, and typing searches only that list. [Favorites](favorites.md#all-favorites) explains how to reorder them.

`⌥→` (`Alt+→`) on a bookmark that lies in another folder, in **Recents**, in search results or inside a folder, goes to its folder with the bookmark selected. **Go to folder** in its `⌘K` menu does the same.

`⌘K` on a folder row has the folder's own actions:

- **Open all** its bookmarks, also those in its subfolders, in new tabs or **in a new window**. An empty folder has nothing to open.
- **New bookmark here**: the bookmark form with this folder chosen.
- **Rename folder…**
- **Delete folder**: deletes it with everything in it, and asks first.

**Bookmarks bar**, **Other bookmarks** and **Mobile bookmarks** can't be renamed or deleted. The lists, such as **All favorites**, have no `⌘K` menu.

## Pick several

To act on several rows at once, pick them: `⇧↑` / `⇧↓` picks the rows from where you started to the row you move to (moving back unpicks them), `⌘`-click (`Ctrl`-click) or `⇧→` picks or unpicks one row, and `⇧`-click picks a range. `⇧→` works on the selected row when the cursor is at the end of the search text. Plain `↑` `↓` move without losing what you picked, so you can skip rows: `⇧↓` a few rows, `↓` past one, then `⇧→` to add the next. The selected row stands out with a brighter fill among the picked rows. It works in [`/tabs`](commands.md#tabs), [`/history`](commands.md#history), the bookmark search and bookmark folder commands such as `/w`, inside a folder or across folders in what your typing finds. Picking a history stack or a tab group's row picks all its listed pages or tabs. Folders can be picked too, except **Bookmarks bar**, **Other bookmarks**, **Mobile bookmarks** and the lists, such as **All favorites**.

The footer then shows **↵ / ⌘K Actions for N …**, such as **Actions for 3 tabs**, **Actions for 4 pages** or **Actions for 2 bookmarks** (**N items** once a folder is among them). `⌘K` opens the actions for all picked rows. In `/tabs` and the bookmarks, `↵` does too, instead of opening or switching; in `/history`, `↵` still opens the page. `esc`, typing, or entering another folder clears what you picked.

[`/tabs`](commands.md#tabs) and [`/history`](commands.md#history) list their own actions. For bookmarks:

- **Open N bookmarks** opens them in new tabs, also the bookmarks in the picked folders and their subfolders. **Open all in a new window** opens them together in a new window.
- **Move N bookmarks to a folder…** lists every folder with the folders above it under its name (**Top level** for the folders Chrome keeps at the top, such as **Bookmarks bar**). The folder the picked bookmarks are all in is marked **Here now**. Type to filter, `↵` moves them there, and `esc` goes back to the actions. A folder can't be moved into itself or into a folder inside it: the palette says so and stays in the list.
- **Copy N URLs** copies the addresses of the bookmarks **Open** would open, one per line.
- **Add N to favorites**, or **Remove N from favorites** for those that already are.
- **Delete N bookmarks** deletes them, and a picked folder with everything in it. It asks first, since it can't be undone.

After moving, grouping, changing favorites, deleting or closing, the list shows the change and nothing is picked any more. Opening, copying and moving tabs to a new window close the palette.

## Step back with esc

`esc` takes one step back at a time, in the same order in every command:

1. Pages you picked in `/history`, tabs you picked in `/tabs` and bookmarks you picked are unpicked.
2. What you typed is cleared. A command such as `/history` stays, and so does the folder you are in.
3. You leave the folders and lists you entered and go back to the top.
4. The palette closes.

From the `⌘K` actions, a form or `/keys` opened from somewhere else, `esc` first goes back to where you came from. When an action asks first, `esc` answers no and the menu stays. The footer shows what `esc` does next: **Clear**, **Up to …** or **Close**. `⌘⇧K` closes the palette at once.

## Open

| Key | Opens |
| --- | --- |
| `↵` | In a new tab, or as set in **Open with ↵** |
| `⌘↵` (`Ctrl+↵`) | The other of same tab and new tab |
| `⇧↵` | In a new window, or the same tab when `↵` opens a new window |
| Middle click | In a new tab |

## Add and edit bookmarks

**Add current site as bookmark** opens a form with the page's title as the name, its URL, and the folder you last saved to (the Bookmarks bar the first time). When the page is already bookmarked it reads **Edit bookmark for this page**. **Create new bookmark** opens the same form empty. On these rows the footer says **↵ Open form**. In a bookmark folder command such as `/w` these actions are there too, and new bookmarks start in the command's folder.

In the form, `tab` or `↵` moves between Name, URL and Folder. `↵` on Folder opens your folders as a list: type to filter, `↵` picks one and `esc` goes back to the form. To put the bookmark in a new folder, type its name: **New folder "Clients"** offers to create it inside the folder chosen in the form. Type a path such as `work/clients` to create it somewhere else: the part before the last `/` is searched like any folder, so `work` finds your Work folder, and `/clients` creates it at the top of the Bookmarks bar. The folder is made when you save the bookmark. `⌘↵` (`Ctrl+↵`) saves and `esc` goes back. `https://` is added to a URL without a scheme.

## Actions with ⌘K

![The ⌘K actions menu](/img/screens/actions.png)

`⌘K` (`Ctrl+K`) opens the actions for the selected result. Type to filter them; `esc` goes back one step. For a bookmark you can **Go to folder** (when it lies in another folder than the one you are in), **Edit bookmark** (the same form: name, URL, and folder to move it), **Copy URL**, or **Delete** it.

History stacks in [`/history`](commands.md#history), tab groups in [`/tabs`](commands.md#tabs) and [bookmark folders](#folders) have `⌘K` actions of their own, and their footer shows **⌘K Actions**. To act on several rows at once, [pick them](#pick-several).

Actions that can't easily be undone ask first, in a row right under the action: **Delete bookmark**, **Delete folder**, **Close other tabs (N)**, **Close group (N tabs)**, **Close N tabs**, **Remove N pages from history**, **Remove all** from a history stack, and a custom source's actions that have a `confirm`. Opening more than 15 pages at once asks too. `↵` says yes and runs it, `esc` says no. Closing one tab, removing one page from history and ungrouping don't ask.

**Rename group…** and **Rename folder…** put the name in the search field: change it and press `↵` to save, or `esc` to go back to the actions. When an action is done, the list shows the change: a deleted folder is gone and an ungrouped group becomes plain tabs.

## Welcome and update card

The first time you open the palette, a card under the search field welcomes you, with **Open settings** and **Read the manual**. After Konkord Commander updates, the card says which version you now have, with **What's new** for the changelog.

The card shows only when nothing is typed: start typing and it steps aside, clear the field and it is back. `⌥↵` (`Alt+↵`) runs its first button and `⌥⌫` (`Alt+⌫`) dismisses it, as the keys on the card say; the `×` dismisses it too. Once you dismiss it or use a button, it is gone for good, on every computer where you use Chrome with the same profile.

## Change what each row shows

The gear at the bottom right of the palette (or `⌘B`, `Ctrl+B`) opens a menu with the version, **Send feedback**, **Manual**, **Changelog** and **About Konkord Commander**, then **Switch row style**, **Width** (Small, Normal or Wide, changed with `←` `→` or a click, and saved like the setting) and **Keyboard shortcuts**, and last **Settings**. `↑` `↓` move in it and `esc` closes it.

Press `⌘U` (`Ctrl+U`), or **Switch row style** in the gear menu, to cycle the row layout: title only → title and description → title, description and info → title and info. Layouts that would look the same in the list you are looking at are skipped, so inside a bookmark folder, where rows have no info on the right, each press shows or hides the description line. Each press saves the [Show details and Show info](settings.md#results) settings. Hidden text is still searched.
