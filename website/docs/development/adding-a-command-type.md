---
title: Adding a command type
---

# Adding a command type

1. Add the type to `COMMAND_TYPES` and its options to `CommandConfig` in `src/shared/commands.ts`, with validation in `validateCommand`.
2. Write a factory that returns a `Provider` (see `src/shared/types.ts`) for one configured command, as `createGithubProvider` does.
3. Map the type to that factory in `toProvider` in `src/background/providers/index.ts`.
4. Add its fields to the command editor in `options.html` and `src/options/commands.ts`.

Providers are rebuilt whenever commands change, so a new command works in the palette without a reload.

Before adding a type for one service, consider a [custom source](../custom-sources.md): it needs no change to the extension.
