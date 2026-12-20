---
title: Settings
---

# Settings

Open the settings from the gear menu at the bottom right of the palette (or `⌘B`, `Ctrl+B`), then **Settings**, with [`/settings`](commands.md#settings) to jump straight to a page or a single setting, or by right-clicking the toolbar icon and choosing **Options**. They sync with your Chrome profile and apply immediately, even to an open palette.

The sidebar on the left lists the pages: **General** holds Appearance, Palette, Commands, Keyboard and Export/Import, and **Sources** holds History. `↑` / `↓` move between them. Type in **Search settings** at the top of the sidebar to find a setting on any page: only the matching settings show, under the name of their page, and folded sections open when a match is inside. `esc` or choosing a page ends the search. The installed version is shown under the name at the top of the sidebar.

## Appearance

![Accent colours](/img/screens/accents.png)

- **Theme:** System, Light or Dark.
- **Accent colour:** each accent is a pair of colours. One tints the backgrounds of the palette and the settings page; the other is the highlight, for the selected row, the glow, the chosen option and the on/off switches. Graphite (the default: neutral grey with coral), Konkord (warm espresso with peach), Ocean (navy with aqua), Forest (deep green with amber), Dusk (indigo with pink), Wine (burgundy with gold) or Nordic (cool slate with mint). Each swatch shows its pair split in two, and the name of the one you picked shows beside them. Light mode uses the same pairs with pale tinted backgrounds.
- **Width:** small, normal or wide palette. Long folder paths on the right wrap onto two lines and drop the leading "Bookmarks bar" when they still do not fit.

Click **More appearance** for the rest:

- **Density:** comfortable or compact rows.
- **Group headers:** whether headers such as the days in `/history` and the windows in `/tabs` sit on the left (the default) or in the middle, with their count badge next to them. They stay at the top while you scroll their rows.
- **Blur page:** blurs the page behind the palette. On by default.
- **Dim page:** how dark the page behind the palette gets, 70% by default. Light mode dims a little less.
- **Glow:** a soft light in your accent's highlight colour behind the palette, and on the settings page, from 0% (none) to 100%. 30% by default.
- **Transparency:** how much of the page shows through the palette, from 0% (solid) to 60%. 15% by default.

The preview at the top shows the palette over a sample page with your choices. Once you change an Appearance setting, **Reset to defaults** appears next to the Appearance heading; it puts them all back, after asking.

## Results

- **Open with ↵:** same tab, new tab (the default) or new window. `⌘↵` and `⇧↵` follow it, and the palette footer shows what each key does.
- **Show details:** the line under each title, such as the URL or a description.
- **Show info:** the info on the right, such as folder, window, time or Private.

Hidden text is still searched. Press `⌘U` (`Ctrl+U`) in the palette to cycle between the four combinations.

## Palette

The **Palette** page sets what the palette shows before you type, in every search that has these groups: **Favorites** in the bookmark search, bookmark folder commands, `/tabs`, GitHub commands and [custom sources](custom-sources.md); **Recents** in the bookmark search, bookmark folder commands, `/tabs`, GitHub commands and custom sources.

- **Favorites:** how many of your [favorites](favorites.md) show, in your order: Off, 3, 5 (the default), 10 or All. The rest are behind an **All favorites** row at the end of the group. With Off, the group is left out and a **Favorites** row under **Lists** opens them all.
- **Recents:** how many of the bookmarks, repos or custom source results you opened through Konkord Commander, or tabs you switched to in `/tabs`, show, newest first: Off, 3, 5 (the default), 10 or All. The rest are behind **All recents**; with Off, a **Recents** row under **Lists** opens them all.
- **Recents in /tabs:** on by default. Lists the tabs you switched to, in any window, as a **Recents** group in `/tabs`. Off removes that group and the **Recents** row under **Lists** there, and tab switches are no longer noted; what was noted is erased.

With Off, the **Lists** group holds a row for it even while the list is empty. [Favorites](favorites.md) explains how they are listed in each command. The note under each says what the current choice does. **All favorites**, **All recents** and the rows under **Lists** are entered like a folder; in **All favorites**, `⌥↑` and `⌥↓` (`Alt+↑` and `Alt+↓`) change the order.

## History

The **History** page sets how `/history` sorts what you type for, which pages it stacks together, and which pages it leaves out.

**Sort matches by** picks the order while you type (before you type, pages are always listed by day, newest first). The line under it explains the current choice, and [Search](search.md#habit-in-history) shows how each one weighs matches:

- **Habit** (the default): good matches you visit often and recently come first. Your habits reorder close matches, but never lift a poor match above a much better one.
- **Best match:** the best match on title and URL comes first; the newest visit breaks ties.
- **Address:** matches in the URL count most, and the shortest URL wins, so sites and repos come before their subpages.
- **Newest:** every page that matches all your words, newest visit first.

Under **Stacks**, each stack shows its name, what it matches and how many pages from your last 30 days it gathers. Click one to change or delete it. **+ Add stack** asks for a name and the start of the addresses to stack, and lists a few of your recent pages that would go into it, with the matching part marked. **Use a regular expression instead** switches the pattern to a regular expression. You can also make one without leaving the palette: in `/history`, press `⌘K` on a page and pick **Create stack**. The form starts with the page's URL as the pattern and its host name as the name; shorten the URL to the part the pages share, then press `⌘↵` (`Ctrl+↵`) to create it. On a stack's own row, `⌘K` → **Edit this stack** opens this page with that stack marked; click it to change it.

There are two ways to match, both ignoring case:

- **Start of URL** (the default) takes pages whose address begins with the pattern, ignoring `http://`, `https://` and `www.`. `github.com/acme/porter/pull/` gathers the pull requests of one repo.
- **Regular expression** matches anywhere in the address.

In `/history`, the pages that match fold into one row titled with the stack's name. It says how many pages the stack holds (while you type, how many match) and which page is on top, with card edges beneath it. `↵` or `→` opens the stack right where it is, with its pages indented below. `↵` on a page opens it, and `↵` on the stack's row, or `←` anywhere in it, folds it again. `→` and `←` do this when the cursor is at the end or start of the search text, so they still move the cursor while you edit. `⌥→` (`Alt+→`) opens every stack in the list at once and `⌥←` (`Alt+←`) folds them all, wherever the cursor is.

**Fold stacks** sets when stacks fold:

- **Always** (the default): every stack with two or more pages starts folded.
- **Over 3 pages**: stacks with up to three pages start open, so you see the pages right away; bigger stacks start folded.
- **Never**: every page is its own row. Your stacks are kept, greyed out, for when you turn them back on.

More about how stacks behave:

- Before you type, each day gets its own stacks, so a stack under **Today** only holds pages from today.
- While you type, the pages that match fold into their stacks the same way.
- In a regular expression, a part in parentheses makes one stack per value. With `github\.com/([^/]+/[^/]+)/pull/` named "Pull requests", you get "Pull requests · acme/porter" and "Pull requests · acme/api".
- A page goes into the first stack it matches, and a stack with only one page shows as a plain page.

A stack whose expression is not valid says so and is ignored.

Under **Hidden pages**, each rule says what it hides, such as "Everything on google.no", and how many pages from your last 30 days it hides; **Remove** takes it away. Pages stay in Chrome's history; they are only left out of `/history`. **+ Hide pages** asks for an address you want gone, then offers how much like it to hide: the same page with any query, everything under one of its folders, everything on its site or domain, only this page, or a regular expression. Each choice shows how many pages it would hide.

**Edit all as text** shows every rule as one regular expression per line; a page is left out when its URL matches any of them, ignoring case. For example, `github\.com/[^/]+/[^/]+/pull/` hides GitHub pull requests but keeps the repos and their pull request lists.

You can also add a filter from the palette: in `/history`, press `⌘K` on a page and pick **Hide pages like this**. The form shows the page's URL with the part that will be hidden in green, and lets you choose what to hide: the same page with any query (such as every Google search), everything under one of the page's folders, everything on its site, everything on its domain and subdomains, only this page, or a custom pattern. A custom pattern is a regular expression; when it does not match the page, or reaches beyond the page's domain so it would hide pages on other sites, the URL turns orange with a warning, and `⌘↵` (`Ctrl+↵`) asks whether you are sure before saving. **Change later in Settings → History** at the bottom opens this page.

Common patterns:

| To hide | Pattern |
| --- | --- |
| A whole site | `acme\.test/` |
| A site and all its subdomains | `google\.no/` |
| Everything under a path | `github\.com/acme/porter/` |
| One page with any query | `acme\.test/search` |
| GitHub pull requests | `github\.com/[^/]+/[^/]+/pull/` |
| Google searches | `google\.[a-z.]+/search\?` |
| Sign-in and sign-out pages | `/(login\|logout\|signin\|sign-in\|signout\|oauth\|sso)\b` |
| Local development | `//(localhost\|127\.0\.0\.1)(:\d+)?/` |
| Any address with a query string | `\?.` |

In a pattern, escape a dot as `\.` and a question mark as `\?`; `[^/]+` stands for one part of a path, and `(a|b)` for either word.

Each line shows how many of your pages from the last 30 days it hides, or why it is not a valid regular expression. Lines that are not valid are ignored, so a typo never breaks the search. The filters only hide pages in `/history`; your Chrome history is not changed.

## Keyboard

**In the palette** lists the palette's own shortcuts: **Gear menu** (`⌘B`), **Keyboard shortcuts** (`⌘I`), **Switch row style** (`⌘U`), **Actions** (`⌘K`) and **Add to favorites** (`⇧⌘S`); on Windows and Linux they use `Ctrl`. To change one, click it and press the new keys: `⌘` (`Ctrl`) with a letter or digit, and Shift or `⌥` (`Alt`) if you like. Keys Chrome or macOS need (new tab, close tab, quit, hide, …), the search field's editing keys (copy, paste, undo, …), the keys that open the palette, another palette shortcut and your commands' shortcuts are refused, with the reason. **Reset** puts one back, **Reset all to defaults** all of them.

Letters follow your keyboard layout: on AZERTY, QWERTZ or Dvorak a shortcut is the key that types its letter, and on Greek or Cyrillic layouts the key where the letter sits on a US keyboard. Digits are the digit row.

**Anywhere in Chrome** shows the shortcuts that open the palette, `/tabs` and `/history`. Chrome keeps these; **Change them in Chrome** opens `chrome://extensions/shortcuts`.

## Export and import

The **Export/Import** page saves your settings, commands and favorites to a `.json` file, or loads them from one, for example on another computer.

**Export** never puts tokens in the file, so a settings file is safe to keep or share. After importing on another computer, add your tokens again under **Commands**. **Import…** says what the file holds and replaces your settings, commands and favorites after you confirm. The tokens you already have are kept for commands that are in the file.
