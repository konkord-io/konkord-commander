# Security policy

## Reporting a vulnerability

Please report security problems privately, not in a public issue: use GitHub's [Report a vulnerability](https://github.com/konkord-io/konkord-commander/security/advisories/new) form. Only the maintainers see the report, and you can discuss it with them there until a fix is released.

Include what you found, how to reproduce it (a test page or steps), and the extension version from Settings or `chrome://extensions`.

## In scope

Anything in this repository that could let a website, another extension or a custom source:

- see or change what is typed into or shown by the palette
- read bookmarks, tabs, history, settings or tokens
- make the extension open links, run actions or send data it should not
- run code in the extension or in its pages

The website at [commander.konkord.io](https://commander.konkord.io) is in scope too.

## Supported versions

Fixes go into the latest release on the Chrome Web Store. Please check that the problem still exists in the latest version.

## How the extension is kept safe

[Privacy and security](https://commander.konkord.io/docs/privacy) explains what the extension does to stay safe, how every release is tested against a hostile page before it is published, and what it can't protect against.
