---
title: Search
description: How Konkord Commander matches what you type and decides which result comes first.
---

# Search

Every search in the palette works the same way: bookmarks, `/tabs`, `/history`, GitHub commands, `/settings`, the command list and the `⌘K` actions. This page explains which results match what you type, and in which order they come.

## How words match

Type one or more words, separated by spaces.

- **Every word must match.** Each word has to appear somewhere in the result: in the title, the URL, the folder path or whatever else that search looks at. The words can be in any order and in different places, so `acme web` finds **acme/web** and `bill dash` finds **Billing dashboard**.
- **A word in lowercase appears as typed**, with case ignored. `vg.no` finds `www.vg.no` and nothing else, and `api` finds **Acme API reference**.
- **A word with capitals also matches word starts.** Each capital begins a new word part: `BFE` finds **B**lender **F**usion **E**lite, and `BuCa` finds ID. **Bu**zz **Ca**rgo. A part counts when it starts a word or a camelCase hump, such as the **H** in GitHub. A word with capitals still matches as typed too, so `VG` finds **Forsiden - VG**.

The matching letters are marked in every result, so you can see why it is there.

### Fuzzy, but not letter soup

Classic fuzzy search, as in many code editors, matches any letters in the right order, wherever they are: `bfe` would also find "a**b**out **f**ir**e**". Konkord Commander is forgiving in other ways:

- the order of your words does not matter,
- case does not matter,
- a word can match anywhere in a title, URL or folder,
- capitals let you type just the initials.

It never picks single letters out of the middle of words, though. Every result visibly contains what you typed, and each extra word makes the list shorter in a way you can predict.

## How results are ranked

Each word gets a score from where it matches. Better places score higher:

- **A whole word** beats the start of a word, which beats a camelCase hump, which beats a hit inside a word. `api` ranks **Pipelines · api** above **Capital city rapid transit**.
- **Letters next to each other** beat letters spread over several words.
- **Earlier** in the text beats later.
- **Less text after the match** beats more. The shortest text that ends where your typing ends wins, so a site's own address comes before its subpages, and **acme/web** before **acme/web-legacy**.
- When everything else is equal, **shorter text** wins.

A word counts in the field where it scores best, after the field's weight (below). The result's score is the sum of its words' scores, and the best score comes first.

### Fields and their weights

Each search looks at a few fields and weighs them. A weight of 1 counts in full, 0.5 counts half. That is why a hit in a title ranks above the same hit in a URL. When two results score the same, the tie-break decides.

| Search | Fields and weights | Ties go to | Also |
| --- | --- | --- | --- |
| Bookmarks and bookmark folder commands | title 1, URL 0.8, folder path 0.45 | the newest bookmark | Matching folders come first, under **Folders**. |
| Folders in those searches | name 1, folder path 0.45 | | At least one word must be in the folder's own name, so `prod` lists your Prod folder but not every folder inside it. |
| `/tabs` | title 1, URL 0.8 | the tab you used last | Matches from one tab group stay together. |
| `/history`: **Habit** and **Best match** | title 1, URL 0.8 | the newest visit | **Habit** adds your habits, see below. |
| `/history`: **Address** | URL 1, title 0.6 | the newest visit | |
| `/history`: **Newest** | title 1, URL 0.8 | | Every match, newest visit first; the score only decides what matches. |
| GitHub commands | `owner/name` 1 (just the name inside an org), description 0.35 | the repo pushed last | Archived repos lose 12 points, less than one matched letter earns. Matching orgs and users come first. |
| Custom sources | | | Results keep the source's own order. Your starred results that the source did not send match on title 3 and subtitle 1. |
| **All favorites** and **All recents** | title 1, second line 0.5, info 0.3 | | |
| `/settings` | name 1, where it lives 0.4, what it does 0.3 | | |
| The command list (`/`) | keyword 1, name 0.6 | | |
| `⌘K` actions | label | | |
| Keyboard shortcuts (`⌘I`) | name 1, note 0.5, keys 0.5 | | |

Text you have hidden with **Show details** or **Show info** is still searched.

### Favorites first

While you type, matching [favorites](favorites.md) come before everything else, best match first, in the bookmark search, folder commands, `/tabs`, GitHub commands and custom sources. In `/history` a starred page keeps its place, because that list is sorted by time or habit.

### Habit in /history

With **Sort matches by** set to **Habit** (the default, in [Settings → History](settings.md#history)), `/history` rates how much each page is part of your habits, from 0 to 1:

- half comes from **how often** you visited it, on a sliding scale that is full at 32 visits,
- half comes from **how recently**: full today, nothing after 30 days.

That rating raises the match score by up to 30%. A page you open every day therefore beats a slightly better match you saw once, but a poor match never jumps over a much better one.

`/history` searches the last 30 days first. Older pages that match follow under **Older** as you scroll, ranked the same way.

## Tips

- **Add a word instead of typing more letters.** `acme bill` is often quicker than a long title.
- **Type a folder's name as one of the words** to stay inside it: `work wiki` finds wiki pages in your Work folder. Or enter the folder with `→` and search only there.
- **Use capitals for long names.** `GFE` gets to **Gamma Flux Engine** without spelling it out.
- **Type part of the address** to tell pages with the same title apart: `staging` or `prod`.
- **Star what you open most.** Favorites always come first.
