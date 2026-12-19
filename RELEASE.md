# Releasing Konkord Commander

## Once

1. In the [developer dashboard](https://chrome.google.com/webstore/devconsole), sign in with the account that should own the listing (one publisher per account, ever; use a team account). Pay the fee and turn on 2-step verification.
2. Invite other releasers with **Invite member** (role **Item manager**).
3. **Store listing** tab: the description from `branding/store/description.txt`, category Productivity, the five 1280×800 screenshots in `branding/store/`, the small promo tile `branding/store/promo-tile-440x280.jpg` and the marquee tile `branding/store/marquee-1400x560.jpg` (shown if the item is featured). Retake the screenshots and both tiles with `pnpm --filter konkord-commander-website store-screenshots`. Logo: `branding/logo.png`.

   The logo's source is `branding/logo.svg`; `branding/logo-toolbar.svg` is the same logo with a thin light rim, used for the 16px and 32px toolbar icons so the tile shows on dark toolbars. After changing either, render it to the matching `.png` (`branding/logo.png`, `branding/logo-toolbar.png`) at 1254×1254 with a transparent background (for example from Chromium, which draws its glow correctly), then run `pnpm icons` to write the extension icons, the `/about` logo and the website's favicon and logo, and retake the store images.
4. **Privacy** tab: paste the answers below, and add the website's Privacy page (`/docs/privacy`) as the privacy policy URL.
5. Submit the first version as **Unlisted**, install it from the store, check it, then make it **Public**.
6. Copy the listing's address (it ends in the extension ID) into `STORE_URL` in `website/docusaurus.config.ts` and into the store link in `website/docs/index.md`, so **Add to Chrome** and the Install section point to it.

## Automated uploads (once)

Pushing a `v*` tag runs `.github/workflows/release.yml`: it tests and packages, waits for your approval, then uploads the zip and submits it for review; it goes live as soon as Google approves. GitHub signs in to Google without a stored key (Workload Identity Federation), and only from the `chrome-web-store` environment of this repository.

1. In the Google Cloud project, create the service account and let this repository's `chrome-web-store` environment act as it:

   ```sh
   PROJECT_ID=<your project id>
   gcloud config set project $PROJECT_ID
   gcloud services enable iamcredentials.googleapis.com sts.googleapis.com chromewebstore.googleapis.com
   gcloud iam service-accounts create cws-publisher --display-name="Chrome Web Store publisher"
   gcloud iam workload-identity-pools create github --location=global --display-name="GitHub Actions"
   gcloud iam workload-identity-pools providers create-oidc konkord-commander \
     --location=global --workload-identity-pool=github \
     --issuer-uri=https://token.actions.githubusercontent.com \
     --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.environment=assertion.environment" \
     --attribute-condition="assertion.repository=='konkord-io/konkord-commander' && assertion.environment=='chrome-web-store'"
   PROJECT_NUMBER=$(gcloud projects describe $PROJECT_ID --format='value(projectNumber)')
   gcloud iam service-accounts add-iam-policy-binding cws-publisher@$PROJECT_ID.iam.gserviceaccount.com \
     --role=roles/iam.workloadIdentityUser \
     --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github/attribute.repository/konkord-io/konkord-commander"
   ```

2. Developer dashboard → **Account**: add `cws-publisher@<project id>.iam.gserviceaccount.com` as the publisher's service account (one per publisher).
3. GitHub → repository **Settings → Environments → New environment** `chrome-web-store`: tick **Required reviewers** and add yourself; under **Deployment branches and tags** allow only tags matching `v*`.
4. In that environment, add these **variables** (not secrets; none of them grants access on its own):

   | Variable | Value |
   | --- | --- |
   | `GCP_WORKLOAD_IDENTITY_PROVIDER` | `projects/<project number>/locations/global/workloadIdentityPools/github/providers/konkord-commander` |
   | `GCP_SERVICE_ACCOUNT` | `cws-publisher@<project id>.iam.gserviceaccount.com` |
   | `CWS_PUBLISHER_ID` | Dashboard → **Publisher → Settings** |
   | `CWS_EXTENSION_ID` | The 32-letter ID on the item's **Package** tab |

The API cannot create the store item, so this only works once the first version is in the store (step 5 above).

## Every release

```sh
git checkout main && git pull
pnpm release 1.1.0      # raises the version in package.json and the manifest, drafts CHANGELOG.md
```

1. Edit the new section in `CHANGELOG.md` for users: keep what someone using the extension would notice, group it under **Added**, **Changed** and **Fixed**, and remove the draft line. The draft lists every commit subject since the last tag as a starting point.
2. In a test Chrome profile, run `pnpm package`, **Load unpacked** `release/build` and try the palette, `/tabs`, `/history`, a GitHub command and the settings page.
3. Commit, tag and push:

   ```sh
   pnpm release --tag      # type check and tests, commit "Release 1.1.0", tag v1.1.0, push main and the tag
   ```

4. The tag starts **Actions → Release**: it tests and packages, creates the GitHub Release with the zip and that version's changelog section as notes, and waits for you to approve `chrome-web-store` (**Review deployments**) before uploading to the store. The version goes live when Google approves it.

The push to `main` also redeploys the website, so `commander.konkord.io/changelog` (the **Changelog** entry in the palette's gear menu) shows the new section. After Chrome updates the extension, the palette shows **Updated to 1.1.0 · What's new** once, linking there.

Without the automation, upload `release/konkord-commander-<version>.zip` in the dashboard instead: item → **Package** → **Upload new package** → **Submit for review**.

If a permission is added, update the Privacy tab and the table below first. If rejected, fix what the email names, raise the version, and release again with a new tag.

## Privacy answers

**Single purpose**: Konkord Commander is a keyboard-driven command palette for Chrome. Press a shortcut to search and open your bookmarks, open tabs, browsing history, GitHub repositories and your own services from one search field, and act on the results (open, copy, edit, close) without leaving the keyboard.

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
