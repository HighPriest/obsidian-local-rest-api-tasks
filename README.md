# Local REST API + Tasks

An Obsidian plugin that adds
[Obsidian Tasks](https://github.com/obsidian-tasks-group/obsidian-tasks) to
[Local REST API with MCP](https://github.com/coddingtonbear/obsidian-local-rest-api). You can
list, read, create, update, toggle and delete tasks over the REST API or through the host's MCP
server.

It reads tasks from the Tasks plugin's own cache. Lines are written in the Tasks emoji format,
and toggling uses the Tasks plugin's toggle, so recurring tasks and ✅ dates behave as they do in
the editor.

It enforces no write policy of its own. Any client with the API key can change any note's tasks,
so if a client should only write to some notes, enforce that in the client.

## Requirements

| Needs | Version |
|---|---|
| Obsidian (desktop) | 1.13.1 or later |
| Local REST API with MCP | 5.4.0 or later (extension API 4) |
| Tasks | Enabled. Developed against 8.6. |

If the installed Local REST API is too old, a notice says which version to update to.

## Install

1. From the latest [release](../../releases), download `local-rest-api-tasks-<version>.zip`.
2. Extract it into `<vault>/.obsidian/plugins/`. It holds the `local-rest-api-tasks` folder.
3. In Obsidian, reload plugins and enable **Local REST API + Tasks**.

The release also carries `main.js` and `manifest.json` on their own, for installers such as
BRAT, or to copy into `<vault>/.obsidian/plugins/local-rest-api-tasks/` by hand.

The plugin registers with Local REST API when that plugin loads, including when it loads later
(for example, through a lazy-loading plugin).

## Settings

**Daily note heading**: the heading a new task goes under when it is created in a daily note
and the request names no heading. The default is `Tasks`.

When a task is created, the plugin follows these Tasks settings:

- **Global filter**: the filter is prepended when the description lacks it.
- **Set created date**: today's ➕ date is added unless the request gives `dates.created`.

## Task ids

Every task carries an `id` of the form `<base64url path>:<1-based line>:<8 hex hash>`. An id goes
stale once the task's line changes, and a request with a stale id answers `409`. List or get
the task again for a fresh id. Anywhere an id is accepted, the task's Tasks 🆔 value works too.

## REST API

All routes need the host's API key. The host serves HTTPS on port 27124 with a self-signed
certificate. Trust its certificate (from `/obsidian-local-rest-api.crt`), or pass `-k` to curl as
below.

```sh
export API="https://127.0.0.1:27124"
export AUTH="Authorization: Bearer <your API key>"
```

| Method | Route | Does |
|---|---|---|
| GET | `/tasks/` | List tasks, filtered, sorted and paged |
| POST | `/tasks/` | Create a task (`201`) |
| GET | `/tasks/statuses/` | List the statuses configured in Tasks |
| GET | `/tasks/summary/` | Count the tasks matching the list filters, optionally grouped |
| GET | `/tasks/{id}/` | Get a task with its parent and child tasks and its dependencies |
| PATCH | `/tasks/{id}/` | Change a task's fields |
| DELETE | `/tasks/{id}/` | Delete a task's line |
| POST | `/tasks/{id}/toggle/` | Toggle a task, as clicking its checkbox does |
| POST | `/tasks/{id}/move/` | Move a task, with its nested lines, to another note or heading |
| POST | `/tasks/batch/` | Run up to 100 create, update, toggle, move and delete operations in order |
| GET | `/vault/{path}/tasks/` | List the tasks in one note |
| GET | `/active/tasks/` | List the tasks in the active note |

The full request and response schemas are in the host's OpenAPI spec (`/openapi.yaml`), under
the **Tasks** tag.

### List tasks

```sh
curl -k -H "$AUTH" "$API/tasks/?status=todo&dueBefore=2026-12-31&sort=due,-priority&limit=20"
```

All filters combine with AND. A filter with several values matches any of them, except
`hasDate` and `noDate`, which apply to every date they list, and the `exclude…` filters, which
leave out a task matching any value. Paths and headings can contain commas, so instead of
comma-separating them, repeat the parameter: `?path=Work/&path=Home/`.

| Parameter | Meaning |
|---|---|
| `status` | Status types (`todo`, `in_progress`, `done`, `cancelled`), names or symbols, comma-separated |
| `excludeStatus` | Statuses to leave out, as `status` takes them |
| `open` | `true`: only tasks not done or cancelled; `false`: only done or cancelled tasks |
| `path` | Vault path prefix, e.g. `Work/`; repeat for several |
| `excludePath` | Vault path prefix to leave out; repeat for several |
| `tag` | Tags, with or without `#`, comma-separated |
| `excludeTag` | Tags to leave out, with the tags nested under them, comma-separated |
| `heading` | Heading the task sits under, matched exactly but ignoring case; repeat for several |
| `recurring` | `true`: only recurring tasks; `false`: only tasks without a recurrence |
| `blocked` | `true`: only open tasks waiting (⛔) on an open task, as Tasks' `is blocked`; `false`: every other task |
| `blocking` | `true`: only open tasks an open task waits on, as Tasks' `is blocking`; `false`: every other task |
| `text` | Case-insensitive text in the description |
| `priority` | `highest`, `high`, `medium`, `none`, `low`, `lowest`, comma-separated |
| `dueBefore`, `dueAfter`, `dueOn` | Due date range; before and after are exclusive |
| `scheduledBefore`, `scheduledAfter`, `scheduledOn` | Scheduled date range |
| `startBefore`, `startAfter`, `startOn` | Start date range |
| `createdBefore`, `createdAfter`, `createdOn` | Created date range |
| `doneBefore`, `doneAfter`, `doneOn` | Done date range |
| `cancelledBefore`, `cancelledAfter`, `cancelledOn` | Cancelled date range |
| `happensBefore`, `happensAfter`, `happensOn` | Matches when the due, scheduled or start date is in the range, as Tasks' `happens` does |
| `overdue` | `true`: only open tasks due before today |
| `hasDate` | Dates every task must have: `due`, `scheduled`, `start`, `created`, `done`, `cancelled`, comma-separated |
| `noDate` | Dates no task may have, as `hasDate` takes them; a date in both answers `400` |
| `respectGlobalQuery` | Apply the path exclusions of the Tasks global query (default `true`) |
| `sort` | `due`, `scheduled`, `start`, `created`, `done`, `cancelled`, `happens` (the earliest of due, scheduled and start), `priority` (`-priority` puts the highest first, as Tasks sorts), `urgency` (Tasks' score; `-urgency` puts the most urgent first, as Tasks sorts), `status` (in progress, todo, on hold, done, cancelled, non-task), `description`, `path`; prefix `-` for descending. Tasks without the value come last either way |
| `fields` | Task fields to return, comma-separated, e.g. `description,status,dates`; `id` is always returned |
| `limit`, `offset` | Paging; `limit` is 1–1000 (default 100) |

A date, in a filter or in a create or update body, is `YYYY-MM-DD`, `today`, `yesterday`,
`tomorrow`, or a number of days or weeks from today: `+3d`, `-1w`. Responses always give
`YYYY-MM-DD`. So `?doneAfter=-1w` lists what was done in the last week, and
`?happensBefore=+1d&open=true` what is on for today or overdue.

The response is `{ total, offset, limit, nextOffset, truncated, tasks, ignoredGlobalQuery }`.
`nextOffset` is the `offset` of the next page, or `null` on the last page. `truncated` is always
`false` over REST (see [MCP tools](#mcp-tools)). A task looks like this:

```json
{
  "id": "UHJvamVjdHMvSG9tZS5tZA:12:9f3a61c0",
  "path": "Projects/Home.md",
  "line": 12,
  "status": { "symbol": " ", "name": "Todo", "type": "TODO" },
  "description": "Buy milk #errand",
  "tags": ["#errand"],
  "priority": "high",
  "urgency": 13.6,
  "dates": { "due": "2026-12-06", "scheduled": null, "start": null,
             "created": null, "done": null, "cancelled": null },
  "recurrence": "every week",
  "onCompletion": null,
  "taskId": "milk1",
  "dependsOn": [],
  "blockLink": null,
  "heading": "Shopping",
  "raw": "- [ ] Buy milk #errand 🆔 milk1 ⏫ 🔁 every week 📅 2026-12-06"
}
```

### Summary

`/tasks/summary/` takes the list filters, without `sort`, `limit`, `offset` and `fields`, and
counts the matching tasks: `total`, `open` (not done or cancelled), and the open tasks
`overdue` and `dueToday`. With `groupBy` (`status`, `priority`, `path`, `folder`, `tag` or
`heading`) it also counts them per group, largest group first. A task with several tags counts
under each; tasks without a tag or heading count under `null`. Status groups are keyed by
status name and carry the status `type` and `symbol`. A folder is the note's folder with a
trailing `/`, and `/` for the vault root.

```sh
curl -k -H "$AUTH" "$API/tasks/summary/?open=true&groupBy=folder"
```

```json
{
  "total": 42, "open": 42, "overdue": 3, "dueToday": 2,
  "groups": [{ "key": "Work/", "count": 30 }, { "key": "/", "count": 12 }],
  "truncated": false,
  "ignoredGlobalQuery": []
}
```

### Get, statuses and note tasks

A single task also lists `parentTask`, `childTasks`, `blockedBy` (the tasks it waits on, done
or not), `blocking` (the tasks waiting on it) and `missingDependencies` (⛔ ids no task has).

```sh
curl -k -H "$AUTH" "$API/tasks/UHJvamVjdHMvSG9tZS5tZA:12:9f3a61c0/"
curl -k -H "$AUTH" "$API/tasks/milk1/"
curl -k -H "$AUTH" "$API/tasks/statuses/"
curl -k -H "$AUTH" "$API/vault/Projects/Home.md/tasks/"
curl -k -H "$AUTH" "$API/active/tasks/?fields=line,description"
```

The note routes take `fields` as the list does.

### Create

Give the note as `path` or as `dailyNote` (a date). A daily note must already exist; its path
comes from the Daily Notes core plugin settings. Without `heading`, the task goes under the
daily note heading in a daily note, else at the end of the note. Under a heading, it goes after
the heading's own lines, before its first subheading.

```sh
curl -k -H "$AUTH" -H "Content-Type: application/json" -X POST "$API/tasks/" \
  -d '{"dailyNote": "today", "description": "Buy milk", "tags": ["errand"],
       "priority": "high", "dates": {"due": "+3d"}}'
```

The fields you can set are `description`, `status`, `priority`, `recurrence`, `onCompletion`,
`taskId`, `dependsOn` and `dates` (`due`, `scheduled`, `start`, `created`, `done`,
`cancelled`). On create you can also give `path`, `dailyNote`, `heading` and `tags`. Write
responses are `{ written, tasks }`. `written` lists the lines written, with their new ids, and
`tasks` lists them as Tasks indexed them, if it did so within 2 seconds.

### Update

Send only the fields to change. `null` removes a field, such as a date or the recurrence.

```sh
curl -k -H "$AUTH" -H "Content-Type: application/json" -X PATCH "$API/tasks/milk1/" \
  -d '{"priority": "none", "dates": {"due": null, "scheduled": "2026-12-08"}}'
```

A status change to done goes through the Tasks toggle, as many times as your status cycle needs
(todo → in progress → done, say), so a recurring task also gets its next occurrence. If the
cycle never reaches the requested status, the update answers `409` (`40932`).

### Toggle and delete

```sh
curl -k -H "$AUTH" -X POST "$API/tasks/milk1/toggle/"
curl -k -H "$AUTH" -X DELETE "$API/tasks/milk1/"
curl -k -H "$AUTH" -X DELETE "$API/tasks/milk1/?cascade=true"
```

Deleting a task that has nested lines answers `409` unless `cascade=true`. With `cascade=true`,
the nested lines are deleted too.

### Move

```sh
curl -k -H "$AUTH" -H "Content-Type: application/json" -X POST "$API/tasks/milk1/move/"   -d '{"path": "Projects/Home.md", "heading": "Errands"}'
curl -k -H "$AUTH" -H "Content-Type: application/json" -X POST "$API/tasks/milk1/move/"   -d '{"dailyNote": "tomorrow"}'
```

The body names the target as create does: `path` or `dailyNote`, and an optional `heading`
(default: the daily note heading in a daily note, else the end of the note). The task moves with
the lines nested under it. They are re-indented so the task is top-level at the target, and are
otherwise left byte for byte as they were. The answer is `{ written, tasks }`, with the new ids.

Across notes the copy is written first and the original removed second. If the original changed
in between, the copy is taken back out and the answer is `409` (`40930`). If the copy changed
too, both stay in the vault and the answer is `409` (`40934`), with a message saying where each
one is.

### Batch

```sh
curl -k -H "$AUTH" -H "Content-Type: application/json" -X POST "$API/tasks/batch/" -d '{
  "operations": [
    { "op": "create", "path": "Inbox.md", "description": "Call mum" },
    { "op": "update", "id": "milk1", "priority": "high" },
    { "op": "toggle", "id": "report1" },
    { "op": "move", "id": "trip1", "dailyNote": "tomorrow" },
    { "op": "delete", "id": "old1", "cascade": true }
  ]
}'
```

Each operation takes `op`, the task's `id` (except `create`) and the arguments of its single
route, with `cascade` as a JSON boolean. Up to 100 operations run in order, each written as its
single route writes it. A batch is not a transaction.

- If any operation is invalid, the answer is `400`, naming it as `operations[i]`, and nothing
  runs.
- Otherwise the answer is `200` with one result per operation: `{ index, ok: true, written,
  tasks }` (`deleted` for a delete), `{ index, ok: false, error: { message, errorCode } }`, or
  `{ index, skipped: true }`. After the first failure the rest are skipped, unless
  `stopOnError` is `false`.
- An operation can name a task by an id from before the batch, even after an earlier operation
  shifted its line. It cannot name a line an earlier operation rewrote; make one `update` of it
  instead.
- `written` gives each line's id where it is after the whole batch. Tasks indexes the lines
  once, at the end, so a batch waits at most about 2 seconds.

### State

An authenticated `GET /` on the host includes this plugin's state under
`state["local-rest-api-tasks"]`:

```json
{ "version": "1.0.0", "tasksPlugin": "warm", "taskCount": 214 }
```

`tasksPlugin` is `unavailable` (Tasks is not enabled), `cold` (still indexing, so task routes
answer `503`) or `warm`. `taskCount` is null unless the cache is `warm`.

## MCP tools

The tools appear on the host's MCP endpoint, `https://127.0.0.1:27124/mcp/`. Their arguments
match the REST routes, except that list filters take arrays rather than comma-separated
strings.

| Tool | Does | Hints |
|---|---|---|
| `task_list` | List tasks with filters, sorting and paging | read-only |
| `task_summary` | Count the tasks matching the list filters, optionally grouped | read-only |
| `task_get` | Get a task with its parent and child tasks and its dependencies | read-only |
| `task_status_list` | List the configured statuses | read-only |
| `task_create` | Create a task | write |
| `task_update` | Change a task's fields | write |
| `task_toggle` | Toggle a task | write |
| `task_move` | Move a task, with its nested lines, to another note or heading | write |
| `task_delete` | Delete a task's line, with `cascade` for nested lines | destructive |
| `task_batch` | Run up to 100 create, update, toggle, move and delete operations in order | destructive |

Results are compact JSON, kept small enough for MCP clients:

- `task_list` returns 25 tasks unless given a `limit`. Page with `offset: nextOffset` until
  `nextOffset` is `null`, and pass `fields` to get less per task.
- A result stays under 40,000 characters (about 10k tokens). A `task_list` page that would be
  longer returns the whole tasks that fit, with `truncated: true` and `nextOffset` at the first
  task left out. `task_get` drops tasks from the end of `childTasks`, `blockedBy` and `blocking` instead,
  and also sets `truncated`. `task_summary` drops its smallest groups.
- To count tasks, call `task_summary` rather than paging through `task_list`.

A failed call returns an `isError` result whose text is the error as JSON,
`{"message": "…", "errorCode": 40930}`, with the codes listed under [Errors](#errors).

## Errors

Errors use the host's format: `{ "message": "…", "errorCode": 40930 }`. The HTTP status is the
error code divided by 100.

| Code | Meaning |
|---|---|
| 40030 | A query parameter is unknown or invalid |
| 40031 | The id is neither a task id nor a Tasks 🆔 value |
| 40032 | The request body is invalid |
| 40033 | Unknown status symbol |
| 40034 | The note has no such heading |
| 40430 | The note or daily note does not exist |
| 40431 | No such task |
| 40930 | The task's line changed since its id was issued |
| 40931 | Several tasks share this 🆔 value |
| 40932 | Toggling cannot reach the requested status |
| 40933 | The task has nested lines; delete with `cascade=true` |
| 40934 | A move could not remove the original or take its copy back out; both copies remain |
| 50030 | A batch operation failed for a reason outside these codes; the message says why |
| 50330 | The Tasks plugin is not enabled |
| 50331 | Tasks is still indexing the vault; retry after `Retry-After` seconds |

## Development

Needs Node 22 or later.

```sh
npm install
npm test              # jest
npm run build         # typecheck and bundle main.js
npm run format:check  # Prettier
```

To copy the build into a development vault, set `OBSIDIAN_VAULT`, or write the vault folder into
`.local/vault-path`, then run:

```sh
npm run deploy
```

To release, run `npm version <patch|minor|major>`, which updates `manifest.json` and
`versions.json` and tags the commit `v/<version>`, then `git push --follow-tags`. The release workflow tests and builds the tagged
commit, then drafts a GitHub release with the plugin folder zipped
(`local-rest-api-tasks-<version>.zip`), `main.js` and `manifest.json`. Publish the draft on
GitHub when you are ready.

## License

MIT
