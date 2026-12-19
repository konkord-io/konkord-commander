---
title: Custom sources
---

# Custom sources

A custom source lets a `/` command search your own service. You give the command an address and, if needed, a token. Konkord Commander asks the address what the source can do, sends what is typed to the source's search address, and shows the results and their actions.

![A custom source with grouped results](/img/screens/custom-source.png)

Saving the command asks Chrome for access to the source's site and checks that the source answers; the **Check** button in the command editor runs the same check at any time, and suggests a keyword and name from the source's own name. The token is sent as a Bearer token, only to that site, and kept on this computer.

Try it with the example server from the repository root, which needs only Node:

```sh
node examples/custom-source/server.mjs
```

Then add a command in ⚙ Settings → Commands → **+ Add command** → **Your own service** with address `http://localhost:8787/konkord` and token `dev-token`.

## Requests

Every request carries `Accept: application/json` and, when the command has a token, `Authorization: Bearer <token>`. The token is only ever sent to the source's own site: the address's scheme, host and port. Answers must be JSON. A request that takes longer than 10 seconds is shown as an error.

The address must be https. Plain http is allowed only for `localhost`, for trying a source out. Saving the command asks Chrome for access to the source's site, so the source needs no CORS headers.

On an HTTP error, send `{ "error": "text" }` and the palette shows that text.

## Discovery: `GET <address>`

Asked when the command is used, and kept for five minutes.

```json
{
  "konkord": 1,
  "name": "Acme Ops",
  "placeholder": "Search Acme services and runbooks",
  "search": "/konkord/search",
  "actions": [
    { "id": "status", "label": "Open status page", "description": "status.acme.test", "type": "open", "url": "https://status.acme.test/" }
  ]
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `konkord` | yes | Protocol version, `1`. |
| `search` | yes | Search address. May be relative to the discovery address, and must be on the same site. |
| `name` | no | Shown in the search field ("Search Acme Ops"), and used as the command's name when it is left empty. |
| `placeholder` | no | Text for the empty search field, instead of "Search <name>". |
| `actions` | no | General actions, shown in an **Actions** group on top. Before typing all of them show; while typing, the ones whose label or description matches. ↵ runs one, and the footer names what it does: **Open**, **Copy** or **Run**. |

## Search: `GET <search>?q=<text>&limit=50`

Called for every change of what is typed, also with an empty `q` when nothing is typed yet: answer with whatever is useful then (recent items, things needing attention) or no items.

`limit` is 50 at first. When you answer with a full page (as many items as `limit`), the palette asks again as the person scrolls to the end, with `limit` 50 higher, and shows the longer answer. Answer with fewer items when there are no more; a source that never returns more than 50 simply ends there.

```json
{
  "items": [
    {
      "id": "service:billing",
      "title": "billing",
      "subtitle": "Payments · v2.9.0",
      "detail": "degraded",
      "group": "Services",
      "url": "https://grafana.acme.test/d/billing",
      "actions": [
        { "id": "restart", "label": "Restart", "type": "call", "url": "/konkord/actions", "confirm": "Restart billing?", "danger": true }
      ]
    }
  ],
  "message": "Nothing matches."
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `items[].id` | yes | Unique within the answer; sent back with call actions. A starred result is remembered by its `id`, so keep it the same for the same thing. |
| `items[].title` | yes | The result's main line. |
| `items[].subtitle` | no | The line under the title. |
| `items[].detail` | no | Short text on the right, such as a status. |
| `items[].group` | no | Group header. Results show in the order sent, with a header wherever the group changes, so send each group's results together. |
| `items[].url` | no | What ↵ opens. The site's icon is shown with the result. Without it, ↵ uses the result's first `open` action; a result with neither shows no open keys in the footer, only `⌘K` for its actions. |
| `items[].actions` | no | What ⌘K offers for the result. |
| `message` | no | Shown when there are no items. |

Konkord Commander shows results in the order sent and does not rank them, so the source does the searching. All text is shown as plain text.

## Favorites

Any result can be starred with **Add to favorites** in `⌘K` or `⌘⇧S` (`Ctrl+Shift+S`), and unstarred the same way. Before you type, the command shows its starred results under **Favorites**, above the source's own answer, as many as set in [Settings → Palette](settings.md#palette), with **All favorites** for the rest. While you type, the starred results come first: those among the ones the source sends, and starred results of this command that match what you typed (by title or subtitle) but that the source did not send. See [Favorites](favorites.md).

The source does not need to do anything for this. A favorite is kept with its `title`, `subtitle` and what `↵` opens, so it still shows, and opens, when the source does not send it. Its own `⌘K` actions need the source to have sent it recently; otherwise `⌘K` offers only **Remove from favorites**.

## Recents

Results you open from the command, with `↵` or an **Open** action, are remembered on this computer, newest first, up to 50 per command. Before you type, they show under **Recents**, below **Favorites** and without repeating them, as many as set in [Settings → Palette](settings.md#palette), with **All recents** for the rest (or a **Recents** row under **Lists** when it is Off). A recent shows as the source last sent it, or else with the title, subtitle and address it had when you opened it. Deleting the command forgets its recents.

## Actions

| `type` | Fields | What happens |
| --- | --- | --- |
| `open` | `url` | Opens the URL (in the same tab, a new tab or a new window, like any result). The token is never sent. |
| `copy` | `text` | Copies the text. |
| `call` | `url`, `confirm`, `danger` | Sends a POST to `url`, which must be on the source's site. With `confirm`, the palette shows it as a question in a row under the action (`↵` yes, `esc` no) before sending anything. `danger` shows the action in red. |

Every action has an `id` (unique within its list) and a `label`; general actions may have a `description`.

A `call` sends:

```http
POST /konkord/actions
Authorization: Bearer <token>
Content-Type: application/json

{ "action": "restart", "item": "service:billing" }
```

`item` is `null` for general actions. Answer `{ "message": "Restarting billing…" }` to show a message, or an empty 2xx. The results are searched again afterwards.
