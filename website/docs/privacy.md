---
title: Privacy and security
---

# Privacy and security

Konkord Commander has no account, no server of its own and no analytics. Nothing is sent to the developer or third parties. It can see your bookmarks, tabs and history, so it is built to keep them safe from the web pages you visit.

This page covers what it handles and why it needs each permission, then what it does to stay safe, how that is tested, and the limits.

## In short


- No server, no account, no analytics, and no code loaded from the internet. Everything it runs ships inside the extension.
- The palette runs in the extension's own frame, so the page under it can't see what you type or what you find.
- Web pages can't talk to the extension, load its files or use it to find out which sites you have visited.
- It opens only safe links, and shows every title, address and result as plain text.
- Tokens stay on your computer, go only to the service they belong to, and are never exported.
- Every release is attacked from a hostile test page before it goes to the Chrome Web Store.

## What it handles

- **Bookmarks, tabs and history** are read only in your browser, to search and open them.
- **Settings, `/` commands and favorites** (page URLs, repo names, and the title, subtitle and address of results you starred in a custom source) sync with your own Chrome profile.
- **Recents** (the bookmarks, repos and custom source results you opened through Konkord Commander) stay on this computer. For a custom source result that includes its title, subtitle and address.
- **Incognito:** if you allow the extension in incognito windows, incognito tabs are left out of `/tabs`, tab switches in them are not noted, and what you open from an incognito tab is not added to Recents.
- **Tab switches** (which tabs you switched to, and when) are noted on this computer only while **Recents in /tabs** is on, to list them in `/tabs`. They are kept for the browser session only, up to 50, forgotten when a tab closes, and erased when you turn the setting off.
- **GitHub tokens** stay on this computer and are sent only to GitHub's API.
- **Custom source commands** send what you type in them, with the token you gave, only to the server you configured.
- **Exported settings files** never include tokens, and tokens in files from older versions are ignored on import.

Your data is not sold, not used for unrelated purposes, and not used to decide creditworthiness.

Konkord Commander's use of the data it handles complies with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the [Limited Use](https://developer.chrome.com/docs/webstore/program-policies/limited-use) requirements.

## Permissions

| Permission | Why |
| --- | --- |
| `bookmarks` | Search, open, add, edit, move and delete bookmarks, and limit `/` commands to chosen folders. |
| `tabs` | List and switch to open tabs in `/tabs`, open results in a new tab or window, and know which page the palette was opened on. |
| `tabGroups` | Show and act on tab groups in `/tabs`. |
| `history` | Search and open recently visited pages in `/history`. |
| `scripting` | Show the palette on top of the current page when the shortcut is pressed. |
| `activeTab` | Limits page access to the tab where you pressed the shortcut. |
| `favicon` | Show site icons next to results. |
| `storage` | Save settings, `/` commands and favorites (synced) and recents, GitHub tokens and caches (this computer only). |
| `https://*/*`, `http://localhost/*` (optional) | Asked for one site at a time, only when you add a custom source command pointing to that site. |

## The page under the palette can't see it

When you press the shortcut, Konkord Commander shows the palette over the current page in a frame that belongs to the extension, not to the page. What you type there, and the results it shows, stay inside that frame:

- The page receives none of your keys, not even with listeners that try to catch every key first.
- The page can't read the search box, the results or the frame's contents.
- The page can't press keys or send messages to the palette to make it open, run or delete something.
- The palette is added only when you press the shortcut or click the toolbar button, only in that tab (the `activeTab` permission), and it does not read the page.

The frame's address changes every browser session, so a site can't load the palette itself, hide it in its own page, or use it to detect that the extension is installed.

On pages Chrome doesn't let extensions draw on, such as the Chrome Web Store and `chrome://` pages, and on the rare pages that block the frame, the palette opens in its own small window instead.

## Web pages can't reach the extension

- **No messages from sites.** The extension accepts messages only from its own parts. It does not offer any way for a website to talk to it.
- **No files for sites.** Its pages, scripts and settings can't be loaded by websites. The only exception is the palette frame, at its changing address.
- **No history probing.** Site icons are loaded only inside the extension's own frame, and Chrome's icon service can't be reached from websites, so a site can't load an icon to test whether you have visited another site.

## Only safe links open

What opens depends on where the link comes from:

- `javascript:` and `data:` links never open, from anywhere.
- **Bookmarks** open the address stored in the bookmark, looked up in Chrome's bookmarks, so a `chrome://` or `file://` bookmark you made yourself still works. The bookmark form won't save a `javascript:` or `data:` link.
- **History** opens only pages that are really in your history.
- **Everything else** (GitHub, custom sources, favorites, settings files you import) opens only `http` and `https` pages, plus the extension's own fixed links, such as Chrome's shortcut settings.

## Nothing is shown as code

Tab titles, bookmark names, history entries, repo names and custom source results are always shown as plain text, never as HTML. A page with a title such as `<img onerror=…>` shows exactly that text in `/tabs`, and nothing runs.

## Tokens

- **On this computer only.** GitHub and custom source tokens are kept in the extension's local storage, never synced to your Chrome profile, and never shown to the page under the palette. Only the extension's own pages can read that storage; if Chrome can't set that limit, the extension refuses to work instead of carrying on.
- **Sent only where they belong.** A GitHub token goes only to `api.github.com`; any other address, even one GitHub's API itself points to, is refused. A custom source token goes only to the address you set up for that source.
- **No redirects.** If a custom source answers with a redirect to another address, the extension doesn't follow it, so the token never leaves the address you set up. It tells you to use the source's final address instead.
- **Never exported.** Settings files don't include tokens, and tokens in files from older versions are ignored on import.
- **Read-only GitHub tokens.** The setup asks for a fine-grained token with read-only access to repository metadata, which can't change anything on GitHub.

## Custom sources

A [custom source](custom-sources.md) is a server you choose, so the extension limits what it can do:

- `https` only, except `http://localhost` for testing.
- Chrome asks you for access to that one site when you add the source, and the access is checked before every request. No cookies are sent.
- Search and action requests can go only to the source's own site.
- Its results open only `http` and `https` pages, are shown as plain text, and are cut to a maximum length. A request that takes more than 10 seconds is stopped.

## How it is tested

Every release runs these checks before it can be uploaded to the Chrome Web Store:

- **Attacks from a hostile page.** The built extension is loaded in Chromium and opened over a test page that tries to break in, with and without a strict Content Security Policy. The release stops if the page manages to:
  - see any key typed into the palette, or read its search box or results
  - load or frame the extension's pages and files
  - test which sites you have visited through site icons
  - send messages to the extension, or drive the palette with fake keys and messages
  - run code through a page title shown in the palette
- **Unit tests** for the link rules, the token address checks, the custom source rules, settings file import and the incognito filters.
- **Release build checks.** The packaged extension must not contain development code or source maps, and its version must match the release.

## What it can't protect against

- **A page pretending to be the palette.** Any website can draw something that looks like Konkord Commander. The real palette only appears when you press your shortcut or click the toolbar button; if a palette shows up by itself, don't type into it.
- **Custom sources you add.** A source can show any titles and links in its results (only `http` and `https` ones open). Add only sources you trust.
- **A compromised computer or browser.** If malware controls your computer or Chrome itself, no extension can protect your data.

## Reporting a security problem

Please report security problems privately through GitHub's [Report a vulnerability](https://github.com/konkord-io/konkord-commander/security/advisories/new) form rather than in a public issue.
