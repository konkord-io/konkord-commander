---
title: Privacy
---

# Privacy

Konkord Commander has no account, no server of its own and no analytics. Nothing is sent to the developer or third parties.

## What it handles

- **Bookmarks, tabs and history** are read only in your browser, to search and open them.
- **Settings, `/` commands and favorites** (page URLs, repo names, and the title, subtitle and address of results you starred in a custom source) sync with your own Chrome profile.
- **Recents** (the bookmarks, repos and custom source results you opened through Konkord Commander) stay on this computer. For a custom source result that includes its title, subtitle and address.
- **Incognito:** if you allow the extension in incognito windows, incognito tabs are left out of `/tabs`, tab switches in them are not noted, and what you open from an incognito tab is not added to Recents.
- **Tab switches** (which tabs you switched to, and when) are noted on this computer only while **Recents in /tabs** is on, to list them in `/tabs`. They are kept for the browser session only, up to 50, forgotten when a tab closes, and erased when you turn the setting off.
- **GitHub tokens** stay on this computer and are sent only to GitHub's API.
- **Custom source commands** send what you type in them, with the token you gave, only to the server you configured.
- **Exported settings files** include tokens only if you choose to, and then they are encrypted with a passphrase you set.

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
