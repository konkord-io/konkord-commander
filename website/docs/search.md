---
title: Search
description: How to search smart in Konkord Commander. What to type to find bookmarks, tabs and history fast.
---

# Search

Type a few letters and the palette finds it. These tips work the same in bookmarks, `/tabs`, `/history`, GitHub and `/settings`.

## Use several words

Separate words with spaces. Every word must be found, in any order, in the title or the address.

| Type | Finds |
| --- | --- |
| `tube` | **YouTube** |
| `wiki norway` | **Norway - Wikipedia** |
| `AliEx vivaldi` | A page with **AliEx**press in the title and `vivaldi` in the address |

Each word is looked for on its own, so a space lets one word match the title and the next one the address. A short extra word is often quicker than more letters.

## Use capitals for initials

A capital marks the start of a word. Type only the starts.

| Type | Finds |
| --- | --- |
| `BFE` | **B**lender **F**usion **E**lite |
| `BuCa` | ID. **Bu**zz **Ca**rgo |

## Skip accents and the address start

Accents and Nordic letters don't matter: `elkjop` finds **Elkjøp**, and `vaer` finds **vær**. You can skip `https://` and `www.` too. `vg.no` finds `www.vg.no`.

## Typos are fine

If only a few results match exactly, **Close matches** appear below them. They catch:

- **A small typo**: `gmial` finds **Gmail**, and `calender` finds **Google Calendar**.
- **The first letters of words written together**: `nrktv` finds **NRK TV**.
- **Parts in another order**: `preAli` finds **AliExpress**.

Close matches never push exact matches down.

## No matches? Try a space

If nothing matches but a space would help, the list says so: **Nothing matches. Try a space: AliEx Vi**.

## Narrow it down

- **Type part of the address** to tell pages with the same title apart: `staging` or `prod`.
- **Type a folder's name** as one of the words: `recipes soup` finds soup recipes in your Recipes folder. Or enter the folder with `→` and search only there.
- **Star what you open most.** While you type, favorites come before everything else, except in `/history`. See [Favorites](favorites.md#before-you-type).

## Habit in /history

**Sort matches by** in [Settings → History](settings.md#history) sets the order of `/history` results:

- **Habit** (the default): good matches you visit often and lately come first. A poor match never jumps over a much better one.
- **Best match**: the closest match to what you typed comes first.
- **Address**: matches in the address count most.
- **Newest**: every match, newest visit first.

Older pages that match are listed under **Older**, in the same order.
