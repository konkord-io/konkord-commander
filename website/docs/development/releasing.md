---
title: Releasing
---

# Releasing

[RELEASE.md](https://github.com/konkord-io/konkord-commander/blob/main/RELEASE.md) in the repository has the one-time Chrome Web Store setup and the checklist for every release.

In short: raise the version in `package.json` and `public/manifest.json`, then push a tag such as `v1.0.1`. The **Release** workflow tests and packages the extension, waits for approval, uploads it to the Chrome Web Store and submits it for review; it goes live when Google approves it.

The store asks for a privacy policy URL: use this site's [Privacy](../privacy.md) page.
