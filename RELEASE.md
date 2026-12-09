# Releasing Konkord Commander

## Once

1. In the [developer dashboard](https://chrome.google.com/webstore/devconsole), sign in with the account that should own the listing (one publisher per account, ever; use a team account). Pay the fee and turn on 2-step verification.
2. Invite other releasers with **Invite member** (role **Item manager**).
3. **Store listing** tab: description, category Productivity, at least one 1280×800 screenshot, a 440×280 promo tile. Images from `branding/logo.png`.
4. **Privacy** tab: paste the answers below, and add the website's Privacy page (`/docs/privacy`) as the privacy policy URL.
5. Submit the first version as **Unlisted**, install it from the store, check it, then make it **Public**.
6. Copy the listing's address (it ends in the extension ID) into `STORE_URL` in `website/docusaurus.config.ts` and into the store link in `website/docs/index.md`, so **Add to Chrome** and the Install section point to it.

## Every release

```sh
git checkout main && git pull
# raise "version" in package.json and public/manifest.json (same number, higher than the store's)
pnpm install && pnpm typecheck && pnpm test
pnpm package            # → release/konkord-commander-<version>.zip
```

1. In a test Chrome profile, **Load unpacked** `release/build` and try the palette, `/tabs`, `/history`, a GitHub command and the settings page.
2. Commit and tag:

   ```sh
   git commit -am "Release 1.0.1" && git tag v1.0.1 && git push origin main v1.0.1
   ```

3. Dashboard → item → **Package** → **Upload new package** → **Submit for review**.

If a permission is added, update the Privacy tab and the table below first. If rejected, fix what the email names, raise the version, package and resubmit.

## Privacy answers

**Single purpose**: A keyboard-driven command palette to search and open your bookmarks, open tabs, history and GitHub repositories.

| Permission | Justification |
| --- | --- |
| `bookmarks` | Search, open, add, edit, move and delete bookmarks, and limit `/` commands to chosen folders. |
| `tabs` | List and switch to open tabs in `/tabs`, open results in a new tab or window, and know which page the palette was opened on. |
| `history` | Search and open recently visited pages in `/history`. |
| `scripting` | Show the palette on top of the current page when the shortcut is pressed. |
| `activeTab` | Limits page access to the tab where the user pressed the shortcut. |
| `favicon` | Show site icons next to results. |
| `storage` | Save settings, `/` commands and favorites (synced) and GitHub tokens and caches (this computer only). |
| `https://github.com/*` (optional) | Asked for only when the user signs in to GitHub from the settings page. |
| `https://*/*`, `http://localhost/*` (optional) | Asked for one site at a time, only when the user adds a custom source command pointing to that site, so the extension can send it searches. |

**Data usage**: Handles browsing history, bookmarks and GitHub tokens the user adds. Nothing is sent to the developer or third parties. Bookmarks, tabs and history are read only in the browser. Favorites (page URLs and repo names) sync with the user's own Chrome profile. GitHub tokens stay on this computer and are sent only to GitHub's API. Exported settings files include tokens only if the user chooses to. Custom source commands send what the user types in them, with the token the user gave, only to the server the user configured. Tick: not sold, not used for unrelated purposes, not used for creditworthiness.
