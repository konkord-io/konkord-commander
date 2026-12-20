# Konkord Commander

## Commits

Releases are made by Release Please from the commit subjects, so every commit needs a conventional prefix:

- A short subject under about 72 characters, such as `feat: stacks block on the front page` or `fix: more space under the reachable accounts line`. Put the full description in the body.
- `feat:` is for something users notice, and `fix:` is for a bug. Both go into the changelog and raise the version.
- `docs:`, `chore:`, `ci:`, `test:` and `refactor:` are for everything else. They stay out of the changelog.
- No attribution lines such as Co-Authored-By.

## Releasing

Read `RELEASE.md` before doing any release work. In short:

1. Release Please keeps a release PR open and updates it on every push to main.
2. To reword the changelog, change **both** `CHANGELOG.md` on the PR branch **and** the same section in the PR description, between the `---` lines. The GitHub Release text comes from the description. Push nothing to main between that edit and the merge, because a push regenerates the PR and drops both edits.
3. Merging the PR tags the release, attaches the zip, and starts the Chrome Web Store upload. The upload waits for a maintainer's approval.
4. If the release adds a permission to `public/manifest.json`, the store refuses the submit until the permission's justification is filled in on the dashboard's Privacy tab.

## Checks

Run `pnpm typecheck` and `pnpm test` from the repository root before committing.

`pnpm test:e2e` builds the extension into a temp folder and attacks it from a hostile web page in headless Chromium: key snooping, reading the palette, loading or framing extension files, favicon probing, messaging and markup injection. Run it too when a change touches the overlay, the content script, messaging, the manifest or opening links.
