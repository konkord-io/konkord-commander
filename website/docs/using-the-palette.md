---
title: Using the palette
---

# Using the palette

![The palette searching bookmarks](/img/screens/search.png)

## Search

Type to search your bookmarks. Every space-separated word must appear in the title, URL or folder path, as typed (case is ignored), so `vg.no` finds `www.vg.no` and nothing else. Type capitals to search by word starts: `BFE` finds **B**lender **F**usion **E**lite and `BuCa` finds ID. **Bu**zz **Ca**rgo. Title hits rank highest; a whole word ranks above the start of a word, which ranks above a hit inside a word.

Bookmarklets (`javascript:` URLs) are left out, because Chrome extensions cannot run them.

## Before you type

The bookmark search shows an **Actions** group, then your **Favorites**, then your **Recents**: the 10 bookmarks you most recently opened through Konkord Commander, topped up with recently added bookmarks.

## Open

| Key | Opens |
| --- | --- |
| `↵` | In a new tab, or as set in **Open with ↵** |
| `⌘↵` (`Ctrl+↵`) | The other of same tab and new tab |
| `⇧↵` | In a new window, or the same tab when `↵` opens a new window |
| Middle click | In a new tab |

## Add and edit bookmarks

**Add current site as bookmark** opens a form with the page's title as the name, its URL, and the folder you last saved to (the Bookmarks bar the first time). When the page is already bookmarked it reads **Edit bookmark for this page** instead. **Create new bookmark** opens the same form empty.

In the form, `tab` or `↵` moves between Name, URL and Folder. `↵` on Folder opens your folders as a list: type to filter, `↵` picks one and `esc` goes back to the form. `⌘↵` (`Ctrl+↵`) saves and `esc` goes back. `https://` is added to a URL without a scheme.

In a bookmark-folder command such as `/w` the actions are there too, and new bookmarks start in the command's folder.

## Actions with ⌘K

![The ⌘K actions menu](/img/screens/actions.png)

`⌘K` (`Ctrl+K`) opens the actions for the selected result. For a bookmark you can **Edit bookmark** (the same form: name, URL, and folder to move it), **Copy URL**, or **Delete** it after a confirmation. Type to filter the actions. `esc` goes back one step.

## Change what each row shows

The gear at the bottom right of the palette (or `⌘;`, `Ctrl+;`; `⇧⌘;`, `Ctrl+Shift+;` on Nordic and German keyboards) opens a menu with the version, **Send feedback**, **Manual**, **Changelog** and **About Konkord Commander**, then **Switch row style**, **Width** (Small, Normal or Wide, changed with `←` `→` or a click, and saved like the setting) and **Keyboard shortcuts**, and last **Settings**. `↑` `↓` move in it and `esc` closes it.

Press `⌘.` (`Ctrl+.`), or **Switch row style** in the gear menu, to cycle the row layout: title only → title and description → title, description and info → title and info. Each press saves the [Show details and Show info](settings.md#results) settings. Hidden text is still searched.
