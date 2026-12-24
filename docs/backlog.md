# Docs backlog

Open findings from an audit of `website/docs` after 1.1.0 (2026-12-20). None of them is decided yet: ask the owner one at a time, recommended option first, and prototype anything visual first. Docs describe the published product, and commits use `docs:`.

- [ ] 1. A guided "first five minutes" in Getting started.
- [ ] 2. A Troubleshooting page (shortcut taken, palette doesn't open on `chrome://` pages, GitHub token, custom source Check fails).
- [ ] 3. A History and stacks page of its own; today it is spread across Settings.
- [ ] 4. Break up walls of prose into steps, tables and screenshots.
- [ ] 5. Remove facts repeated across pages and cross-link instead.
- [ ] 6. "Go to folder" is documented in the wrong place.
- [ ] 7. Factual slip: `/history` with pages picked: `↵` opens all picked pages. Check the docs against this.
- [x] 8. The privacy page didn't mention the `tabGroups` permission. It does now.
- [ ] 9. Remove developer-only text from user docs (GitHub OAuth client ID, "repository root", "build it yourself").
- [ ] 10. How-tos for setting up each command type.
- [ ] 11. Missing: the "Updated to X · What's new" notice, settings deep links, the info labels on tabs and repos, "Unknown command".
- [ ] 12. Consistent wording (Pick several, Favorites/Recents, `⌘K` actions).
- [ ] 13. Sidebar order. The smallest version just adds Troubleshooting plus History and stacks.
- [ ] 14. New screenshots for whatever is added.

Items 7 and 8 are plain errors, so fix them first.
