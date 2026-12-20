---
title: Using the palette
---

# Using the palette

`⌘⇧K` (`Ctrl+Shift+K`) opens the palette on top of the page you are on. It starts in your bookmarks, because that is what most people open most often: type a few letters and `↵`.

Everything else is a keystroke or two away:

- **Open tabs:** `/tabs`, or `⌘⇧E` (`Ctrl+Shift+E`) from anywhere in Chrome, lists your tabs by window. Switch to one, or pick several to move, group or close.
- **History:** `/history`, or `⌘⇧Y` (`Ctrl+Shift+Y`), searches the pages you visited, with repeated pages such as build runs or docs folded into [stacks](settings.md#history).
- **More commands:** type `/` to list them: [GitHub repos](github.md) across your orgs, [your own services](custom-sources.md), and [bookmark folders](commands.md#your-own-commands) as commands of their own, such as `/w` for your Work folder.
- **Actions:** `⌘K` (`Ctrl+K`) on any result shows what you can do with it, such as edit, copy, move or close.

The rest of this page covers what works the same everywhere, shown with the bookmarks: searching, folders, picking several rows, opening and the `⌘K` actions. [Commands](commands.md) covers each command.

![The palette searching bookmarks](/img/screens/search.png)

## Search bookmarks

Type to search your bookmarks. Every word you type must appear in the title, URL or folder path, in any order, and capitals match word starts: `BFE` finds **B**lender **F**usion **E**lite. [Search](search.md) explains how words match and which results come first.

Folders whose name matches come first, under **Folders**, so typing `prod` puts your Prod folder one key away. `↵` enters a folder and you go on searching inside it. Typing `favorites` or `recents` (or the start of them, such as `fav`) puts the **Favorites** or **Recents** list there too. The matching bookmarks follow under **Bookmarks**; matching favorites come first. Pages you starred that are not bookmarked are searched as well.

Bookmarklets (`javascript:` URLs) are left out, because Chrome extensions cannot run them.

Long lists never end without saying so: when there are more results than fit, more load as you scroll down or move the selection near the end, with **Loading more…** at the bottom while they come. This is the same in every command.

## Before you type

The bookmark search shows an **Actions** group, then your **Favorites** (every page you starred, in your order), then your **Recents**: the bookmarks you most recently opened through Konkord Commander, newest first. Only bookmarks you opened from here are listed, so the **Recents** group does not appear until you have opened one. Favorites are not repeated in **Recents**.

How many favorites and recents show is set in [Settings → Palette](settings.md#palette): Off, 3, 5 (the default), 10 or All. When there are more, the group ends with **All favorites** or **All recents**, which says how many more there are and opens the whole list. A list set to Off shows as a single **Favorites** or **Recents** row under **Lists** instead, which is there even while the list is empty. These rows are entered like a [folder](#folders). GitHub commands show their favorites and recents the same way; [Custom sources](custom-sources.md) show their favorites and the results you opened from them the same way, and `/tabs` shows its favorites the same way, and its **Recents** are the tabs you switched to (see [`/tabs`](commands.md#tabs)); switch that off with **Recents in /tabs**.

For example, with five favorites and a few opened bookmarks, the first screen of the bookmark search reads, top to bottom:

1. **Actions**: **Add current site as bookmark** and **Create new bookmark**.
2. **Favorites** 5: the pages you starred, in your order.
3. **Recents** 3: the bookmarks you opened last, newest first, without the favorites among them.
4. **Lists**: only for a list set to Off, such as a single **Recents** row.
5. Your bookmarks, starting with the Bookmarks bar's folders.

![The first screen of the bookmark search](/img/screens/favorites.png)

Below them come your bookmarks as Chrome's bookmarks bar shows them: its folders, then its bookmarks, then **Other bookmarks** (and **Mobile bookmarks**) when it holds anything.

## Group headers and their counts

Every group header, such as **Favorites**, **Today** or **This window**, ends with a small round badge that says how many rows the group holds; a stack or a tab group counts as the pages or tabs inside it. The **Actions** header has no badge. A group that shows only part of its rows, such as five of seven favorites, counts all of them. When more rows load as you scroll, as in [`/history`](commands.md#history) or a long list of results, the badge shows how many are loaded so far with a plus, such as **50+**, and changes to the exact number once the end is reached.

## Folders

A folder row has a folder icon, says how many bookmarks and folders it holds, and ends with `›`. `↵`, or `→` with the cursor at the end of the search text, enters it: the folder's name becomes a chip in the search field, and the list shows what the folder holds, folders first, then bookmarks, in Chrome's order. Folders inside folders work the same, at any depth, and each level adds a chip. In a folder command such as `/w`, the chips come after the command: `/w` **Acme Platform** `›`.

Typing inside a folder searches that folder and everything below it, with folders whose name matches first. The path on the right of each row starts below the folder you are in.

`⌫` with nothing typed, or `←` with the cursor at the start, goes up one level, with the folder you left selected. `esc` clears what you typed; with nothing typed, it leaves the folders and goes straight back to the top, with the folder you were in selected there.

The **Favorites** and **Recents** lists (the **All favorites** and **All recents** rows, or the rows under **Lists**) are entered the same way: the list's name becomes the chip, the placeholder says **Search in Favorites**, typing searches only that list, and `⌫`, `←` and `esc` take you back. In **All favorites**, with nothing typed, `⌥↑` and `⌥↓` (`Alt+↑` and `Alt+↓`) move the selected favorite up or down in your order; the footer shows **⌥↑ ⌥↓ Move** there.

`⌘K` on a folder row has the folder's own actions: **Open all** its bookmarks, also those in its subfolders, in new tabs or **in a new window**; **New bookmark here**, the bookmark form with this folder chosen; **Rename folder…**; and **Delete folder**, which deletes it with everything in it and asks first. Opening more than 15 bookmarks asks first too. **Bookmarks bar**, **Other bookmarks** and **Mobile bookmarks** can't be renamed or deleted, and an empty folder has nothing to open. The lists, such as **All favorites**, have no `⌘K` menu.

## Pick several

To act on several rows at once, pick them: `⇧↑` / `⇧↓` picks the row you move to, `⌘`-click (`Ctrl`-click) toggles one row, and `⇧`-click picks a range. It works in [`/tabs`](commands.md#tabs), [`/history`](commands.md#history), the bookmark search and bookmark folder commands such as `/w`, where you can pick inside a folder or in what your typing finds, across folders. Picking a history stack or a tab group's row picks all its pages or tabs that are listed. In the bookmark search and folder commands folders can be picked too; **Bookmarks bar**, **Other bookmarks**, **Mobile bookmarks** and the lists, such as **All favorites**, can't.

The footer then shows **↵ / ⌘K Actions for N …**, such as **Actions for 3 tabs**, **Actions for 4 pages** or **Actions for 2 bookmarks** (**N items** once a folder is among them). With rows picked, `⌘K` opens the actions for all of them, and in `/tabs` and the bookmarks `↵` does too, instead of opening or switching; in `/history`, `↵` still opens the page. `esc`, typing, or entering another folder clears what you picked.

What you can do depends on where you are:

- **`/tabs`:** **Move N tabs to this window** (shown when some are in another window, and moving only those), **Move N tabs to a new window**, **Group N tabs…** (asks for the group's name; leave it empty for a group without one), **Copy N URLs**, **Add N to favorites** (or **Remove N from favorites**) and **Close N tabs**, which asks first.
- **`/history`:** **Remove N pages from history**, which asks first since it can't be undone, and **Add N to favorites** (or **Remove N from favorites**).
- **Bookmarks:**
  - **Open N bookmarks** opens them in new tabs, also the bookmarks in the picked folders and their subfolders, and **Open all in a new window** opens them together in a new window. Opening more than 15 asks first.
  - **Move N bookmarks to a folder…** lists every folder with the folders above it under its name (**Top level** for the folders Chrome keeps at the top, such as **Bookmarks bar**). The folder the picked bookmarks are all in is marked **Here now**. Type to filter, and `↵` moves them there; `esc` goes back to the actions. A folder can't be moved into itself or into a folder inside it: the palette says so and stays in the list.
  - **Copy N URLs** copies the addresses of the bookmarks **Open** would open, one per line.
  - **Add N to favorites**, or **Remove N from favorites** for those that already are.
  - **Delete N bookmarks** deletes them, and a picked folder with everything in it. It asks first, since it can't be undone.

After moving, grouping, changing favorites, deleting or closing, the list shows the change and nothing is picked any more; opening, copying and moving tabs to a new window close the palette.

`⌥→` (`Alt+→`) on a bookmark that lies in another folder, in **Recents**, in search results or inside a folder, goes to the folder it is in, with the bookmark selected. **Go to folder** in its `⌘K` menu does the same.

## Step back with esc

`esc` takes one step back at a time, in the same order in every command:

1. Pages you picked in `/history`, tabs you picked in `/tabs` and bookmarks you picked are unpicked.
2. What you typed is cleared. A command such as `/history` stays, and so does the folder you are in.
3. You leave the folders and lists you entered and go back to the top.
4. The palette closes.

From the `⌘K` actions, a form or `/keys` opened from somewhere else, `esc` first goes back to where you came from. When an action in the `⌘K` menu asks first, `esc` answers no and the menu stays. The footer always shows what `esc` will do next: **Clear**, **Up to …** or **Close**. `⌘⇧K` closes the palette at once, wherever you are.

## Open

| Key | Opens |
| --- | --- |
| `↵` | In a new tab, or as set in **Open with ↵** |
| `⌘↵` (`Ctrl+↵`) | The other of same tab and new tab |
| `⇧↵` | In a new window, or the same tab when `↵` opens a new window |
| Middle click | In a new tab |

## Add and edit bookmarks

**Add current site as bookmark** opens a form with the page's title as the name, its URL, and the folder you last saved to (the Bookmarks bar the first time). When the page is already bookmarked it reads **Edit bookmark for this page** instead. **Create new bookmark** opens the same form empty. On these rows the footer says **↵ Open form**.

In the form, `tab` or `↵` moves between Name, URL and Folder. `↵` on Folder opens your folders as a list: type to filter, `↵` picks one and `esc` goes back to the form. `⌘↵` (`Ctrl+↵`) saves and `esc` goes back. `https://` is added to a URL without a scheme.

In a bookmark-folder command such as `/w` the actions are there too, and new bookmarks start in the command's folder.

## Actions with ⌘K

![The ⌘K actions menu](/img/screens/actions.png)

`⌘K` (`Ctrl+K`) opens the actions for the selected result. For a bookmark you can **Go to folder** (when it lies in another folder than the one you are in), **Edit bookmark** (the same form: name, URL, and folder to move it), **Copy URL**, or **Delete** it, which asks first, since it can't be undone. Type to filter the actions. `esc` goes back one step.

History stacks in [`/history`](commands.md#history), tab groups in [`/tabs`](commands.md#tabs) and [bookmark folders](#folders) have `⌘K` actions of their own, and their footer shows **⌘K Actions**. Actions that can't easily be undone ask first, in a row right under the action: **Delete bookmark**, **Delete folder**, **Close other tabs (N)**, **Close group (N tabs)**, **Close N tabs**, **Remove N pages from history**, **Remove all** from a history stack, and a custom source's actions that have a `confirm`. `↵` says yes and runs it, `esc` says no. Closing one tab, removing one page from history and ungrouping don't ask. Opening more than 15 pages at once asks the same way. To act on several rows at once, [pick them](#pick-several). **Rename group…** and **Rename folder…** put the name in the search field: change it and press `↵` to save, or `esc` to go back to the actions. When an action is done, the list shows the change: a deleted folder is gone and an ungrouped group becomes plain tabs.

## Change what each row shows

The gear at the bottom right of the palette (or `⌘B`, `Ctrl+B`) opens a menu with the version, **Send feedback**, **Manual**, **Changelog** and **About Konkord Commander**, then **Switch row style**, **Width** (Small, Normal or Wide, changed with `←` `→` or a click, and saved like the setting) and **Keyboard shortcuts**, and last **Settings**. `↑` `↓` move in it and `esc` closes it.

Press `⌘U` (`Ctrl+U`), or **Switch row style** in the gear menu, to cycle the row layout: title only → title and description → title, description and info → title and info. Each press saves the [Show details and Show info](settings.md#results) settings. Hidden text is still searched.
