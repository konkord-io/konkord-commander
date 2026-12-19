---
title: Releasing
---

# Releasing

[RELEASE.md](https://github.com/konkord-io/konkord-commander/blob/main/RELEASE.md) in the repository has the one-time Chrome Web Store setup and the checklist for every release.

In short: push commits with a conventional prefix (`feat:`, `fix:`) to `main`. Release Please keeps a release PR open with the new version and changelog; merging it tags the release and attaches the zip to the GitHub Release. The workflow then waits for approval, uploads the zip to the Chrome Web Store and submits it for review. It goes live when Google approves it.

The store asks for a privacy policy URL: use this site's [Privacy](../privacy.md) page.
