# Design decisions

Decisions the owner made about shipped and planned features, one section per feature, newest first. Each section says what is decided as it stands now. Add a section here when the owner makes a decision, and fold later changes into it. Don't reopen a decision without asking.

## Pick or unpick one row with ⇧→

Decided 2026-12-21, issue #51. Built.

- `⇧→` picks or unpicks the selected row in lists where several rows can be picked, like `⌘`-click. It works only when the caret is at the end of the search text, or the field is empty. It toggles in place; there is no `⇧←` to unpick. It ends the current `⇧` span, as `⌘`-click does.
- Rejected: `Tab` / `⇧Tab` (fzf-style), `⇧Space` (clashes with typing) and `⌘.`.
- The reason: `⇧↑↓` only picks ranges, and single rows should be added or removed without the mouse.
- The footer hint is `⇧↑↓ / ⇧→ Pick more`. A selected row that is also picked gets a brighter accent fill (accent text 24% mixed into the soft background).

## Row style: Title and info by default

Decided 2026-12-21, PR #41.

- New installs default to "Title and info" (`showUrl` false, `showFolder` true).
- `⌘U` skips row styles that would look the same in the current list, so inside a bookmark folder it only toggles the description line.
- No full path on rows inside a folder: the search field's chips already show it. Keep folder listing rows without info on the right.

## Welcome and update card

Decided 2026-12-20, built in PR #36.

- Style "Inset card" between the search field and the results (`src/ui/notice-card.ts`, `.bp-notice*` in `palette.css`).
- Update notices live in the card, and the footer "What's new" pill is gone. The update line is one fixed text: "See what changed in this version." (no per-release highlights).
- Welcome text: "Search bookmarks, tabs, history, GitHub repos and your own services from any page. Make it yours in Settings, or read the manual to get up and running." It names GitHub and your own services on purpose.
- It shows on every open until the × or a button is used, then never again. Dismissals are kept in `chrome.storage.sync` as `dismissedNotices` (last 20), and the pending notice in local `notice` (`src/background/notices.ts`).
- It is hidden while typing and returns when the field is cleared. `⌥↵` runs the first button and `⌥⌫` dismisses.
- Keys are shown in the card (chips on the button and beside ×), not in the footer, because `.bp-hints` clips overflow and footer hints got cut off with a favorite selected at Small width.
- A future "tip" notice can reuse the card. New notice kinds go through `noticeContent` and the `Notice` type.

## `/tabs` favorites: one row per page

Decided 2026-12-20, PR #34.

- A favorite page open in several tabs is one row: the tab used last, with "window · last used" on the right, like Recents.
- `↵` switches to it. `→` unfolds one row per tab, with "window · Group X · Tab N · last used".
- The owner first picked one row per tab, then changed to one row per page while it was being built, so a pick can still change until its PR is reviewed.

## Chrome Web Store screenshots

Decided 2026-12-20, built in PR #33.

- The old shots (dark palette over a 70%-dimmed sample page) read as near-black on both store themes.
- The chosen style is "Branded + headline": the website's `#0d0d10` background with a coral glow, a centred headline and subline on top, and the palette captured alone at 2× (the `.bp-panel` element) shown large below.
- Built into `website/scripts/screenshots.mjs` (`--store`) with draft headlines (`STORE_HEADLINES` in the script) and the dark palette. The images are uploaded to the store by hand.
- Open: final headlines, and whether to add a light palette.

## New Tab takeover

Decided 2026-12-20, PRs #28 and #30.

- On `chrome://newtab`, where injection is blocked, Commander opens its own extension page in that tab and shows the palette with the overlay look. Other restricted pages (`chrome://extensions`, the Web Store) keep the native fallback window.
- Rejected: always the native window, replacing the New Tab page with `chrome_url_overrides`, and a side panel or toolbar popup.
- The reason: two different views (overlay and native window) were confusing, and New Tab is the common case. An empty tab has nothing to lose.
- Look: a branded backdrop (dark with a soft accent glow and the name, following Theme). `Esc` goes back to New Tab. The tab title stays "New Tab". `↵` opens in the same tab, replacing Commander's page.
- On that page, opening in a new tab reuses the same tab, and leaving loads `chrome://newtab/` afresh (Chrome skips the New Tab history entry, so `goBack` fails).
- Focus (PR #30): loading the page into the New Tab tab with `tabs.update` leaves the keyboard in the address bar, so the takeover opens a new tab in its place and closes the New Tab one. Playwright fakes window focus, so focus bugs only show in real Chrome.
- The New Tab page must behave exactly like the overlay on normal pages.

## Smart search

Decided 2026-12-20, PR #25.

- One search behaviour, called "Smart": no type switch and no setting. Don't bring back search modes or the word "fuzzy".
- Exact words match as before. When fewer than 3 results match exactly, up to 5 close matches follow under a "Close matches" header, never interleaved.
- A close match is one of: word-start pieces for lowercase words (`nrktv`, `bfe`; the match that starts most words wins), capital pieces in any order with 2 or more letters each (`preAli`), or a typo in a word of 5 or more letters with the right first letter (`gmial`).
- Also: accents and ø/æ/å are folded, URL escapes are decoded, and `https://` and `www.` are ignored. A "Try a space" hint shows as a status line. Learning from picks was left out.
- Rejected: a "Forgiving" mode (it differed in 1 of 23 test queries and only added noise), classic fuzzy and fuzzy-in-pieces (letter soup), a cycling type label in the field, and splitting capital pieces across title and URL (a space does that).
- The reason: no query was found where the three types differed, and Smart only differs when the exact match fails.

## Security hardening

Decided 2026-12-20; shipped in 1.1.2.

- **Typing leak:** the overlay runs `palette.html` in an extension-origin iframe, and `palette.html` is web-accessible with `use_dynamic_url: true`, so the page can't see what is typed or found. Rejected: capture listeners (not a real fix) and always using the popup window.
- **Link schemes, by source:** never `javascript:` or `data:`. Bookmarks open their stored URL, looked up by id. History opens only URLs really in history. Everything else opens `http`/`https` plus the extension's own fixed `chrome://` links.
- **Exports:** never include tokens, and the Export note says so. Tokens in old files are ignored on import. Passphrase encryption was considered and dropped as too complicated.
- **Custom source redirects:** never followed. Requests use `redirect: "manual"`, so the user gets a clear "redirected, use the final address" message. `"error"` was rejected because it looks like a network failure.
- **Also:** the unused github.com permission and device sign-in code are gone; the privacy docs list the `tabGroups` permission and recommend a fine-grained token; the extension fails closed if the storage access-level lock fails; incognito tabs stay out of `/tabs` and Recents.
- **Bookmark form:** refuses `javascript:` and `data:` URLs (`chrome://` and `file://` are still allowed).
- **Browser attack tests:** `pnpm test:e2e` (a hostile page against the built extension) runs in the release job before packaging and the store upload.
- **GitHub repository settings** (set through the API, not in the repo): private vulnerability reporting, secret scanning with push protection, Dependabot alerts (no automatic PRs), CodeQL default setup, and the rulesets "Protect main" (no force push or deletion; direct commits still allowed) and "Protect release tags" (`v*` can't be moved or deleted). Code quality checks and a strict PR-only main were declined.

## Autostack and History settings layout

Decided 2026-12-20, PR #24 (issue #2).

1. Count per day group before typing, and across all matches while typing, the same as stacks you make yourself.
2. A domain is the host as shown, without `www.` (`docs.acme.test` and `acme.test` are separate).
3. The threshold is 5 by default, adjustable from 2 to 50. Autostack is on by default for new installs since 2026-12-21 (PR #38); existing users keep their saved value, with no migration.
4. Exceptions: "Don't autostack this site" in the `⌘K` menu, and an excluded-hosts list in Settings → History, each with Remove.
5. "Make this a stack" opens the Create stack form, prefilled with `host/` and the host as the name.
6. It follows Fold stacks: Never turns autostack off and greys out its controls, and "Over 3 pages" applies too.
7. Your own stacks win: autostack only folds pages that match none of your stacks.
8. Lean text ("Lean is amazing"): the whole History page is trimmed, not just Autostack. No intro under Results; one short line per sort and fold choice (for example "Pages you open often and recently first.", "Every stack folds into one row."); tips cut to "⌘K on a page in /history → Create stack." and "… → Hide pages like this."; "Nothing is hidden."; the Autostack note "Stacks a site's pages without a rule. Your own stacks come first."; the stepper label "Pages from one site, per day" with no note; "Never autostack" only shows once a site is listed.
9. Page layout, "Stacks together" with roomy spacing: Results holds only Sort matches by. Then one STACKS group: a card with Fold stacks, then the sub-sections "Your stacks" (with Add stack) and "Autostack" (the switch and the stepper in one card), with smaller non-uppercase sub-headings (13px, 20–28px gap).
10. Roomy spacing applies to all settings pages, through the shared settings CSS: sections 48px apart, rows at least 58px with 14px 18px padding, 12px before tips, 18px between cards.

## View consistency across sources

Decided 2026-12-19, with later additions the same day and on 2026-12-21. The goal is one set of practices across bookmarks, history, tabs and GitHub.

**Core decisions**

1. `Esc` steps out in every source: picked rows, then typed text, then entered folders (straight to the top), then close. `⌘⇧K` still closes at once.
2. `⌥→` keeps both meanings: "go to its folder" on a row that lives in a folder, and "open every stack" in lists with stacks.
3. Favorites and Recents counts: one setting for every source, on a **Palette** page under General: Off / 3 / 5 / 10 / All for each.
4. Off or capped groups become "Favorites ›" and "Recents ›" folder rows above the bookmarks bar, entered like folders, with a chip.
5. Bookmark Recents means opened from here only, with no topping up from recently added bookmarks.
6. The empty palette's Favorites show every starred page, bookmarked or not. Repos stay in their GitHub command. Starring from `/history` is allowed.
7. Favorites keep your own order. New favorites go at the end, and `⌥↑` / `⌥↓` inside "All favorites" moves a row.
8. GitHub accounts and tokens stay per command. A GitHub settings page may at most list commands and which still need a token, and is not wanted for now.
9. Settings search uses one shared index. `/settings glow` in the palette lists single settings, and `↵` opens the page on that setting.
10. Sidebar Sources are per kind: Bookmarks and History (GitHub only if it gets settings). Commands stay on the Commands page.
11. "One list / By folder" stays removed from folder commands.
12. Folder chips go after the command: `/w [Acme Platform] ›`.
13. Untrue footer and `/keys` hints and silent 50-row cuts are bugs to fix without asking.

**`⌘K` on containers**

- History stack: Open all, Open all in a new window, Copy URLs, Edit this stack, Remove all from history.
- Tab group: Switch to, Move to a new window, Rename, Ungroup, Close group.
- Bookmark folder: Open all, Open all in a new window, New bookmark here, Rename, Delete folder.
- Destructive actions ask first inside the menu, in the question row. Delete bookmark, Close other tabs and removing several pages from `/history` use it too, and the old separate confirm view is gone.
- "Open all" asks above 15 pages. "Edit this stack" opens the History settings on that stack.

**GitHub**

- Orgs and users can be entered: `↵` or `→` on an org row enters it, with a chip and its repos most recently pushed first. `⌘↵` opens the org on GitHub.
- Org rows read "Organization · N repos" (no count when not cached) with a chevron. Inside an org, more repos load on scroll, and an uncached org shows "Loading <org>'s repos…".
- `⌘K` on an org gives "Pages for X", with Open on GitHub (`⌘↵`) first. Typing at the top shows matching orgs above the Repos group. Entering an org is not a recent.
- An uncached GitHub recent shows "Opened 2 hours ago" instead of "Recently opened"; the description replaces it once the repos are loaded.

**Picking several rows**

- `/tabs`: picking works as in `/history`, and picking a group picks its tabs. `↵` or `⌘K` opens the actions menu: Move to this window, Move to a new window, Group…, Copy URLs, Add to favorites, Close (asks first). "Bookmark N tabs" was dropped.
- Bookmarks: Open N, Open all in a new window, Move N to a folder… (a filterable folder list, with the current folder marked "Here now"), Copy N URLs, Add N to favorites, Delete N (asks first, "This can't be undone."). Folders can be picked too, and the labels then say "items". Picking works while browsing a folder and in typing results.

**Counts and Recents**

- Header counts: a round badge (the stacks' `.bp-stack-count`) right after the header text, with no "·" before it, for example "TODAY (8)" with the 8 in a badge. Stack badges stay on the right. There is no count on Actions. When the total is unknown (lists that load more), the badge shows "50+", then the exact number once the end is reached.
- `/tabs` Recents: any tab you switch to counts as recent, in any window. The tab you're on and favorites are left out. The right-hand column shows "Window 2 · 5 min ago". It has its own switch, "Recents in /tabs", on the Palette page. Off means no Recents group and no Lists row in `/tabs`, and tab switches aren't recorded.
- Typing in your own sources also searches saved favorites the source no longer returns. Your own sources get Recents: opened results, remembered per command and stored locally.

**Settings**

- No Bookmarks page in Settings for now. The favorites and recents counts live on the Palette page and cover every search. Add a Bookmarks page only when there are bookmark-only settings; candidates are showing the bookmarks bar listing before you type (including Other and Mobile bookmarks) and Clear recents.
- Accents are colour pairs, and Graphite is one of them, not a theme. Each accent has **surfaces** (background and panel tint) and a **highlight** (selection, accent text, chips, icon tile, glow, the selected segment, on/off switches). The pairs: Graphite (default; neutral grey like the website plus coral), Konkord (warm espresso plus peach), Ocean (navy plus aqua), Forest (deep green plus amber), Dusk (indigo plus pink), Wine (burgundy plus gold), Nordic (cool slate plus mint). Light mode uses the same pairs with pale tinted surfaces.
- Swatches are split on the diagonal: surfaces top-left, highlight bottom-right, with the pair's name beside them. The selected segment gets a highlight tint and highlight text, with no border and no shadow. On/off switches use the highlight; green stays for success messages only. Theme stays System · Light · Dark.
- Old saved accents map to the new pairs: Konkord→Konkord, Blue→Ocean, Purple→Dusk, Pink→Dusk, Orange→Wine, Green→Forest, Graphite→Graphite. Anyone without a saved choice gets Graphite.
- When a name collides with an existing setting (as "theme" and "accent" did), ask before renaming the existing one.

## Bookmark folders

Decided 2026-12-19; typing behaviour changed 2026-12-21 (PR #55).

- Empty palette: drill-in. Recents on top, then the bookmarks bar as Chrome shows it (folders, then loose bookmarks, then Other bookmarks). `↵` or `→` enters a folder, which becomes a chip in the search field; `⌫` on an empty field or `←` goes up; typing searches the folder and everything under it. Any depth.
- Typing: folder rows. Matching favorites come first, then folders whose name matches as rows (`↵` enters and keeps searching inside), then bookmarks ranked as before.
- `⌥→` on any bookmark row jumps into its folder with it selected.
- `/` folder commands (like `/w`) start inside their folder and drill the same way, replacing the flat "A › B" headers.
- "Go to folder" is in the bookmark's `⌘K` actions.
- The reason: people sort bookmarks on purpose, and folders are user-made and multi-level, unlike history stacks, which are automatic and one level.

## Settings sidebar

Approved 2026-12-19 ("settings are perfect now").

- Block: the sidebar and the page are one centred block, about 1060px wide: a 240px sidebar, a 20px gap and an up-to-780px page. The sidebar is not pinned to the window edge.
- Sidebar: a darker translucent box with a 16px radius, a thin border and a shadow. It stays in place while the page scrolls. Inside: the logo and "Konkord Commander" (title vertically centred on the logo), a "Search settings" field, and the groups General and Sources with icon rows.
- Sync note: "Settings sync with your Chrome profile." sits under the box as small muted text, outside it.
- Each page sits in its own rounded frame (16px) with a page head: an icon tile, a title and a one-line description. The title is no bigger than the sidebar's "Konkord Commander" (15px).
- Search filters rows across all pages, opens folded sections that contain a match, and dims sidebar items with no match.
- The preview frame is clipped with `clip-path: inset(0 round 12px)` so its corners have no arcs.
- The reason: the top tab bar had too many tabs.
- Which pages go in the sidebar follows "View consistency across sources": a Palette page now, Bookmarks and History under Sources, and no GitHub or Bookmarks page for now.
