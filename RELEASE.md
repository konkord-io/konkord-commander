# Releasing Konkord Commander

How to publish Konkord Commander to the Chrome Web Store. Part 1 is done once; part 2 is the checklist for every release.

## 1. One-time setup

### Developer account

1. Sign in at the [Chrome Web Store developer dashboard](https://chrome.google.com/webstore/devconsole) with the Google account that should own the listing.
2. Pay the one-time registration fee and turn on 2-step verification; the dashboard requires both.
3. A Google account can create only one publisher, ever, so pick the account that should own Konkord Commander long term (a shared team account rather than a personal one). Google Workspace is not needed.
4. To let more people release, open the publisher's account settings in the dashboard and use **Invite member**. Members need no developer registration or fee of their own. Give each one a role: **Viewer** (read only), **Item manager** (create, update and publish items) or **Admin** (also manages members). Older docs describe sharing a publisher through a Google Group; member invites replace that.
5. Make sure the publisher's contact email accepts mail from outside the organization, including Google's noreply sender, so review notices arrive.

### Icons

Already done: the icons in `public/icons/` are made from the full-size logo in `branding/logo.png` and listed in `public/manifest.json`. The store rejects an upload without the 128×128 icon, and `pnpm package` warns if it goes missing.

When the logo changes, replace `branding/logo.png` (square, transparent corners) and run `pnpm icons` (needs ImageMagick: `brew install imagemagick`). It writes 16, 32 and 48 px icons with the logo edge to edge for the toolbar, and the 128 px store icon with the logo at 96×96 and 16 px of transparent padding, as the Chrome Web Store asks. Use `branding/logo.png` for the store listing's images too.

### Store listing

Fill in the **Store listing** tab:

- **Description**: what the palette does, its shortcuts (⌘⇧K / Ctrl+Shift+K, ⌘⇧E for tabs, ⌘⇧Y for history) and the `/` commands. Avoid other companies' product names (such as Finder or Spotlight); "command palette" describes it.
- **Category**: Productivity.
- **Screenshots**: at least one, 1280×800 or 640×400 PNG or JPEG. Good subjects: the palette over a page, a GitHub command with groups, the `/tabs` view, the settings page.
- **Small promo tile**: 440×280.

### Privacy

Fill in the **Privacy** tab. Reviewers compare these answers with the manifest, so keep them in step with `public/manifest.json`.

**Single purpose**: "A keyboard-driven command palette to search and open your bookmarks, open tabs, history and GitHub repositories."

**Permission justifications**:

| Permission | Why it is needed |
| --- | --- |
| `bookmarks` | Search, open, add, edit, move and delete bookmarks, and limit `/` commands to chosen folders. |
| `tabs` | List and switch to open tabs in `/tabs`, open results in a new tab or window, and know which page the palette was opened on. |
| `history` | Search and open recently visited pages in `/history`. |
| `scripting` | Show the palette on top of the current page when the shortcut is pressed. |
| `activeTab` | Limits page access to the tab where the user pressed the shortcut; no other page is touched. |
| `favicon` | Show site icons next to results. |
| `storage` | Save settings, `/` commands and favorites (synced) and GitHub tokens and caches (this computer only). |
| `https://github.com/*` (optional) | Asked for only when the user signs in to GitHub from the settings page. |

**Data usage**: the extension handles browsing history, bookmarks and authentication tokens (GitHub tokens the user adds). None of it is sent to the developer or any third party. Bookmarks, tabs and history are read only in the browser. Favorites (the URLs of pages and the names of GitHub repos the user stars) are kept in Chrome sync storage, which syncs with the user's own Chrome profile. GitHub tokens are stored in `chrome.storage.local` on this computer, never synced, and only sent to GitHub's API to list the user's repositories. The settings page can export settings, commands and favorites to a file on the user's computer; tokens go into that file only when the user says yes to including them. Tick the certifications that data is not sold, not used for unrelated purposes and not used for creditworthiness.

**Privacy policy URL**: required because the extension reads history and stores tokens. Publish a short page (for example on GitHub Pages) that says the above: what is read, that it stays in the browser, that only GitHub's API is contacted and only with the user's own token, and how to remove the data (remove the extension, or delete commands and remove favorites in it).

### First submission

Submit the first version as **Unlisted** (or **Private** for named testers). Install it from the store, check that it works, then change visibility to **Public**. A review that includes `history`, `tabs` and `scripting` usually takes several days.

## 2. Every release

1. **Start from an up-to-date `main`** with everything merged that should ship.
2. **Raise the version** in both `package.json` and `public/manifest.json`. They must match, and each upload must be higher than the last one on the store:
   - fixes: `1.0.0` → `1.0.1`
   - new features: `1.0.1` → `1.1.0`
   - breaking changes to settings or commands: `1.1.0` → `2.0.0`
3. **Check**:

   ```sh
   pnpm install
   pnpm typecheck
   pnpm test
   ```

4. **Package**:

   ```sh
   pnpm package
   ```

   It builds into `release/build` (never `dist/`, so a running `pnpm dev` is not affected) and stops when the versions differ, when source maps or the development reload code would be included, or when the build has no manifest. It warns when the 128px icon is missing. The result is `release/konkord-commander-<version>.zip`.
5. **Try the build**: in `chrome://extensions`, remove any unpacked copy, choose **Load unpacked**, pick `release/build`, and check the palette on a normal page, on the New Tab page (popup window), `/tabs`, `/history`, a GitHub command and the settings page. Removing an unpacked extension deletes its settings and tokens, so use a test Chrome profile for this.
6. **Commit and tag** the version bump on `main`:

   ```sh
   git commit -am "Release 1.0.1"
   git tag v1.0.1
   git push origin main v1.0.1
   ```

7. **Upload**: in the developer dashboard open the item, go to **Package**, **Upload new package**, choose the zip, update the listing or privacy answers if permissions or features changed, and **Submit for review**.
8. **After approval**: the update reaches users automatically within a few hours. Check the store page shows the new version.

### When permissions change

Adding a permission, or a host permission, can make Chrome disable the extension for existing users until they accept it, and it gets a closer review. Before adding one:

- prefer `optional_permissions` / `optional_host_permissions` asked for when the feature is used, as the GitHub sign-in does;
- add its justification to the Privacy tab and to the table above;
- update the privacy policy if it reads or sends new kinds of data.

### If a release is rejected

The rejection email names the policy and usually the permission or text involved. Fix it, package again (raise the version if the dashboard refuses the same number) and resubmit.
