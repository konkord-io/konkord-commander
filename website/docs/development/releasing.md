---
title: Releasing
---

# Releasing

[RELEASE.md](https://github.com/konkord-io/konkord-commander/blob/main/RELEASE.md) in the repository has the one-time Chrome Web Store setup and the checklist for every release.

In short: raise the version in `package.json` and `public/manifest.json`, run `pnpm package`, and upload `release/konkord-commander-<version>.zip`.

The store asks for a privacy policy URL: use this site's [Privacy](../privacy.md) page.
