# Konkord Commander

## Commits

Releases are made by Release Please from the commit subjects, so every commit needs a conventional prefix:

- A short subject under about 72 characters, such as `feat: stacks block on the front page` or `fix: more space under the reachable accounts line`. Put the full description in the body.
- `feat:` is for something users notice, and `fix:` is for a bug. Both go into the changelog and raise the version.
- `docs:`, `chore:`, `ci:`, `test:` and `refactor:` are for everything else. They stay out of the changelog.
- No attribution lines such as Co-Authored-By.

## Branches

Work between releases goes on a dev branch, so nothing reaches main before it is released: a push to main deploys the website and updates the Release Please PR.

- The dev branches are named after the release they lead to: `dev-<major>.<minor>`, such as `dev-1.4` or `dev-2.0`. Several can exist at once, for example a 1.x branch and a 2.0 branch for a major feature. Ask which dev branch the work goes on, and what to call a new one. A 2.0 release needs a `feat!:` commit or a `Release-As: 2.0.0` footer.
- Branch features and fixes from the dev branch, and open their PRs (as drafts) against it, never against main.
- Squash-merge feature and fix PRs into the dev branch, and give each PR a conventional title such as `feat: …`, since the squashed commit takes the PR's title. A merge commit would carry the PR title too, and Release Please would list the change twice: once for the merge commit, once for the commit inside it. GitHub has no merge setting that leaves the title out.
- Merge the dev branch into main only when it is time to release, with a merge commit (not squash), so Release Please still sees each squashed commit's `feat:` or `fix:` prefix. Give that PR a title without a prefix, such as `Release dev-1.4`, so the merge commit itself is not counted.
- When a dev branch is started, open its release PR against main right away, as a draft titled `Release dev-<major>.<minor>`, so the coming release is always in view. Keep it a draft until it is time to release.
- After the release, start the next dev branch from main, with its draft release PR.
- Every PR is opened as a draft. Mark it ready only when it should be merged: CI green, reviewed, fixes in. Put it back to draft before pushing more work to it.

## Design work

Design decisions behind shipped and planned features are in `docs/decisions.md`; add a decision there when the owner makes one.

Every visual, layout, interaction or wording change in the palette, settings or website is prototyped first, before `src/` is touched:

1. Build a small standalone HTML prototype, with every direction switchable side by side when there is more than one way. Don't ask the owner to pick a direction in the abstract.
2. Design the whole screen (layout, where each text belongs, wording, keys, footer hints), not just the element asked about.
3. Feedback on the prototype means changing the prototype and showing it again, not building. Settling one open choice is not approval to build. Build into `src/` only once the owner says the prototype is done or asks for it to be built.
4. Small fixes the owner specifies exactly, such as a word or a colour value, can go straight in.

## Writing

- Examples, UI placeholders, test fixtures, docs and README text use neutral names such as `acme`, `acme-labs` and `octocat`, and made-up people. Never use a real employer's name or a personal handle. `konkord-io` is fine: it is this project's own organisation.
- Write product-facing text (website, user docs, store copy) for the finished, published product: no "not in the store yet" and no interim install steps. Describe installing from the Chrome Web Store with **Add to Chrome**, and keep build-from-source in the Development section. Placeholders that need real values at release, such as `STORE_URL`, get a step in `RELEASE.md` instead of a caveat on the page.
- Call the search "smart search", not "fuzzy". The matcher (`src/shared/fuzzy.ts`) matches whole typed words and capitals as word starts, never scattered letters, so don't promise fzf-style letter matching. Search examples use everyday bookmarks, not acme repositories or custom sources.

## Releasing

Read `RELEASE.md` before doing any release work. In short:

1. Release Please keeps a release PR open and updates it on every push to main.
2. To reword the changelog, change **both** `CHANGELOG.md` on the PR branch **and** the same section in the PR description, between the `---` lines. The GitHub Release text comes from the description. Push nothing to main between that edit and the merge, because a push regenerates the PR and drops both edits.
3. Merging the PR tags the release, attaches the zip, and starts the Chrome Web Store upload. The upload waits for a maintainer's approval.
4. If the release adds a permission to `public/manifest.json`, the store refuses the submit until the permission's justification is filled in on the dashboard's Privacy tab.

## Checks

Run `pnpm typecheck` and `pnpm test` from the repository root before committing.

Verification builds go to a separate folder, never `dist/`, which `pnpm dev` may be serving: a production build there replaces the dev build and drops its reload client, so Chrome runs stale code. Use `KONKORD_OUT_DIR=<temp folder>/dist pnpm build` and point tests at that folder.

`pnpm test:e2e` builds the extension into a temp folder and attacks it from a hostile web page in headless Chromium: key snooping, reading the palette, loading or framing extension files, favicon probing, messaging and markup injection. Run it too when a change touches the overlay, the content script, messaging, the manifest or opening links.

## Front-page demo

The demo on the website's front page runs the extension's real palette and background code (`src/ui/palette.ts` in its `demo` variant, `src/background/index.ts`) on sample data, in `website/src/components/HeroDemo/real/`:

- `fake-chrome.ts` stands in for the `chrome.*` APIs. When extension code starts using a new `chrome.*` call, add it there if the demo goes through that code: an unknown call quietly resolves to nothing.
- `sample-data.ts` holds the bookmarks, tabs, history, settings and the stubbed GitHub and `/ops` answers.
- `script.ts` plays the scenes with real key presses. When a palette key, a provider or a label the script uses changes, update the scene.
- `demo.test.ts` plays every scene against the real code and runs with `pnpm test`. Keep it in step with `script.ts`.

The website workflow also rebuilds on changes under `src/`, so the published demo always runs the current extension code.

## Website dependencies

The website is built with Docusaurus, whose build tools (webpack-dev-server, sockjs and others) often have security advisories. None of them ships in the extension or the published site, but the alerts show on the repository's Security tab, which people deciding whether to trust the extension look at. The `overrides:` in `pnpm-workspace.yaml` force patched versions until Docusaurus updates.

Check for vulnerabilities when you add, remove or upgrade website dependencies (Docusaurus above all), before release work, and when asked about the Security tab:

1. List open alerts: `gh api "repos/konkord-io/konkord-commander/dependabot/alerts?state=open&per_page=100"`, plus `pnpm audit` for what is in the lockfile but not reported yet.
2. For each package, find what pulls it in: `pnpm --filter konkord-commander-website why <package>`. If the latest Docusaurus (`npm view @docusaurus/core version`) still depends on a vulnerable version, add or raise an override to the first patched version.
3. After a Docusaurus upgrade, check each existing override. When the new version already depends on a patched version, remove the override.
4. Verify before committing: `pnpm install --frozen-lockfile`, the website build (`pnpm --filter konkord-commander-website build`, then delete `website/build`), the dev server (`pnpm website`; stop it afterwards), `pnpm test` and `pnpm test:e2e`. If an override breaks the build, say which one rather than forcing it.

Commit overrides as `chore:`, so they don't start a release.
