---
title: Settings
---

# Settings

Open the settings in one of three ways:

- From the gear menu at the bottom right of the palette (or `⌘B`, `Ctrl+B`), then **Settings** (**History settings** in `/history`).
- With [`/settings`](commands.md#settings), to jump to a page or a single setting.
- By right-clicking the toolbar icon and choosing **Options**.

Settings sync with your Chrome profile and apply immediately, even to an open palette.

The sidebar on the left lists the pages: **General** holds Appearance, Palette, Commands, Keyboard and Export/Import, and **Sources** holds History. `↑` / `↓` move between them, and the installed version is shown under the name at the top. **Search settings** at the top of the sidebar finds a setting on any page: only matching settings show, under the name of their page, and folded sections open when a match is inside. `esc` or choosing a page ends the search.

## Appearance

![Accent colours](/img/screens/accents.png)

- **Theme:** System, Light or Dark.
- **Accent colour:** a pair of colours. One tints the backgrounds of the palette and the settings page; the other is the highlight, for the selected row, the letters that match what you type, the glow, the chosen option and the on/off switches. The accents are Graphite (the default: neutral grey with coral), Konkord (warm espresso with peach), Ocean (navy with aqua), Forest (deep green with amber), Dusk (indigo with pink), Wine (burgundy with gold) and Nordic (cool slate with mint). Each swatch shows its pair split in two, with the name of your pick beside them. Light mode uses the same pairs with pale tinted backgrounds.
- **Width:** small, normal or wide palette, also in the palette's gear menu. Long folder paths on the right wrap onto two lines and drop the leading "Bookmarks bar" when they still do not fit.

Click **More appearance** for the rest:

- **Density:** comfortable or compact rows.
- **Group headers:** whether headers such as the days in `/history` and the windows in `/tabs` sit on the left (the default) or in the middle, with their count badge next to them. They stay at the top while you scroll.
- **Blur page:** blurs the page behind the palette. On by default.
- **Dim page:** how dark the page behind the palette gets, 70% by default. Light mode dims a little less.
- **Glow:** a soft light in your accent's highlight colour behind the palette, and on the settings page, from 0% (none) to 100%. 30% by default.
- **Transparency:** how much of the page shows through the palette, from 0% (solid) to 60%. 15% by default.

The preview at the top shows the palette over a sample page with your choices. After you change an Appearance setting, **Reset to defaults** appears next to the heading and puts them all back, after asking.

## Results

- **Open with ↵:** same tab, new tab (the default) or new window. `⌘↵` and `⇧↵` [follow it](using-the-palette.md#open), and the palette footer shows what each key does.
- **Show details:** the line under each title, such as the URL or a description. Off by default.
- **Show info:** the info on the right, such as folder, window, time or Private. On by default. For a bookmark it is the full path of its folder, also when you are inside that folder; a path that does not fit drops "Bookmarks bar /" first, then is cut short.

`⌘U` (`Ctrl+U`) in the palette [cycles](using-the-palette.md#change-what-each-row-shows) between the four combinations.

## Palette

The **Palette** page sets what the palette shows [before you type](using-the-palette.md#before-you-type) in the bookmark search, bookmark folder commands, `/tabs`, GitHub commands and [custom sources](custom-sources.md). The note under each setting says what the current choice does.

- **Favorites:** how many of your [favorites](favorites.md) show, in your order: Off, 3, 5 (the default), 10 or All. The rest are behind **All favorites**; with Off, a **Favorites** row under **Lists** opens them all.
- **Recents:** how many of the bookmarks, repos or custom source results you opened through Konkord Commander, or tabs you switched to in `/tabs`, show, newest first: Off, 3, 5 (the default), 10 or All. The rest are behind **All recents**; with Off, a **Recents** row under **Lists** opens them all.
- **Recents in /tabs:** on by default. Lists the tabs you switched to, in any window, as a **Recents** group in [`/tabs`](commands.md#tabs). Off removes that group and the **Recents** row under **Lists** there, and tab switches are no longer noted; what was noted is erased.

## History

The **History** page sets how `/history` sorts matches, which pages it stacks together, and which pages it leaves out.

**Sort matches by** picks the order while you type; before you type, pages are always listed by day, newest first. The line under it explains the current choice:

- **Habit** (the default): good matches you visit often and recently come first, [within limits](search.md#habit-in-history).
- **Best match:** the best match on title and URL comes first; the newest visit breaks ties.
- **Address:** matches in the URL count most, and the shortest URL wins, so sites and repos come before their subpages.
- **Newest:** every page that matches all your words, newest visit first.

### Stacks

A stack folds pages whose addresses match into one row in `/history`. The **Stacks** part of the page has three pieces: **Fold stacks**, **Your stacks** and [**Autostack**](#autostack).

**Fold stacks** sets when stacks fold:

- **Always** (the default): every stack with two or more pages starts folded.
- **Over 3 pages**: stacks with up to three pages start open, so you see the pages right away; bigger stacks start folded.
- **Never**: every page is its own row, and autostacking stops too. Your stacks and the Autostack settings are kept, greyed out, for when you turn stacks back on.

Under **Your stacks**, each stack shows its name, what it matches and how many pages from your last 30 days it gathers. Click one to change or delete it.

**+ Add stack** asks for a name and the start of the addresses to stack, and lists a few recent pages that would go into it, with the matching part marked. **Use a regular expression instead** switches the pattern to a regular expression. From the palette, `⌘K` → **Create stack** on a page in `/history` opens a form with the page's URL as the pattern and its host name as the name. Shorten the URL to the part the pages share, then press `⌘↵` (`Ctrl+↵`) to create it. On a stack's own row, `⌘K` → **Edit this stack** opens this page with that stack marked.

There are two ways to match, both ignoring case:

- **Start of URL** (the default) takes pages whose address begins with the pattern, ignoring `http://`, `https://` and `www.`. `github.com/acme/porter/pull/` gathers the pull requests of one repo.
- **Regular expression** matches anywhere in the address.

The stack's row is titled with its name, says how many pages it holds (while you type, how many match) and which page is on top, with card edges beneath it. `↵` or `→` opens the stack in place, with its pages indented below, and `↵` on a page opens it. `↵` on the stack's row, or `←` anywhere in it, folds it again. `→` and `←` act only when the cursor is at the end or start of the search text, so they still move the cursor while you edit. `⌥→` (`Alt+→`) opens every stack in the list and `⌥←` (`Alt+←`) folds them all, wherever the cursor is.

More about how stacks behave:

- Before you type, each day gets its own stacks, so a stack under **Today** only holds pages from today. While you type, the pages that match fold into their stacks the same way.
- In a regular expression, a part in parentheses makes one stack per value. With `github\.com/([^/]+/[^/]+)/pull/` named "Pull requests", you get "Pull requests · acme/porter" and "Pull requests · acme/api".
- A page goes into the first stack it matches, and a stack with only one page shows as a plain page.
- A stack whose expression is not valid says so and is ignored.

### Autostack

Autostack makes stacks for you: when you visit enough pages on one site, `/history` folds them into a stack named after the site, such as `docs.acme.test`, without a stack of your own. It is on by default; turn off the **Autostack** switch under **Stacks** to stop it.

**Pages from one site, per day** sets how many pages a site needs before they fold: 5 by default, from 2 to 50. Fewer stay as plain rows.

- **Your stacks come first.** A page that matches one of your stacks goes there, and only the pages left over are counted for autostacking.
- **One site is one host,** as the address shows it, without `www.`: `docs.acme.test` and `acme.test` stack apart.
- **Per day:** before you type, each day counts its own pages, so a site with 6 pages today and 2 yesterday autostacks under **Today** only. While you type, all the pages that match count together.
- An autostack behaves like any other stack: the count, `↵` or `→` to open it in place, and `⌘K` for **Open all**, **Open all in a new window**, **Copy** URLs and **Remove all** from history.

Two more actions in an autostack's `⌘K` menu:

- **Make this a stack** opens the **Create stack** form with the site filled in, such as `docs.acme.test/`, so you can rename it or narrow it down to a part of the site. It then becomes one of your stacks.
- **Don't autostack this site** keeps that site's pages as plain rows from now on. Such sites are listed under **Never autostack**, below the Autostack settings, each with **Remove** to let it autostack again. The list only shows once it holds a site.

### Hidden pages

Hidden pages are left out of `/history` but stay in Chrome's history. Under **Hidden pages**, each rule says what it hides, such as "Everything on google.no", and how many pages from your last 30 days it hides. **Remove** takes it away.

**+ Hide pages** asks for an address you want gone, then offers how much like it to hide, each choice with how many pages it would hide:

- the same page with any query (such as every Google search),
- everything under one of its folders,
- everything on its site, or on its domain and subdomains,
- only this page,
- a regular expression.

From the palette, `⌘K` → **Hide pages like this** on a page in `/history` offers the same choices for that page, with the part of its URL that will be hidden in green. When a custom pattern does not match the page, or reaches beyond the page's domain so it would hide pages on other sites, the URL turns orange with a warning, and `⌘↵` (`Ctrl+↵`) asks whether you are sure before saving. **Change later in Settings → History** at the bottom opens this page.

**Edit all as text** shows every rule as one regular expression per line. A page is left out when its URL matches any of them, ignoring case. For example, `github\.com/[^/]+/[^/]+/pull/` hides GitHub pull requests but keeps the repos and their pull request lists.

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

Each line shows how many of your pages from the last 30 days it hides, or why it is not a valid regular expression. Invalid lines are ignored, so a typo never breaks the search.

## Keyboard

**In the palette** lists its own shortcuts: **Gear menu** (`⌘B`), **Keyboard shortcuts** (`⌘I`), **Switch row style** (`⌘U`), **Actions** (`⌘K`) and **Add to favorites** (`⇧⌘S`); on Windows and Linux they use `Ctrl`. To change one, click it and press the new keys: `⌘` (`Ctrl`) with a letter or digit, and Shift or `⌥` (`Alt`) if you like. Refused, with the reason: keys Chrome or macOS need (new tab, close tab, quit, hide, …), the search field's editing keys (copy, paste, undo, …), the keys that open the palette, another palette shortcut and your commands' shortcuts. **Reset** puts one back, **Reset all to defaults** all of them.

Letters follow your keyboard layout. On AZERTY, QWERTZ or Dvorak a shortcut is the key that types its letter. On Greek or Cyrillic layouts it is the key where the letter sits on a US keyboard. Digits are the digit row.

**Anywhere in Chrome** shows the shortcuts that open the palette, `/tabs` and `/history`. Chrome keeps these; **Change them in Chrome** opens `chrome://extensions/shortcuts`.

## Export and import

The **Export/Import** page saves your settings, commands and favorites to a `.json` file, or loads them from one, for example on another computer.

**Export** never puts tokens in the file, so it is safe to keep or share. **Import…** says what the file holds and replaces your settings, commands and favorites after you confirm. Tokens you already have are kept for commands that are in the file; add any others again under **Commands**.
