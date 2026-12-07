# Changelog

## Unreleased

- The daily note heading setting shows in Obsidian's settings search (declarative settings,
  Obsidian 1.13.0 and later).
- Release assets carry GitHub artifact attestations. Check one with
  `gh attestation verify main.js -R HighPriest/obsidian-local-rest-api-tasks`.
- Fixes from the Obsidian review: typed input parsing, route handlers that return nothing to
  Express, and `window.setTimeout` for popout windows.

## 1.1.1

- The plugin is renamed **Local REST API + Tasks**, as the community plugin directory accepts no
  colon in a name. The id stays `local-rest-api-tasks`, so an installed copy keeps its settings.

## 1.1.0

1.1.0 adds a task summary, moving tasks and batches, many more list filters, relative dates and
smaller MCP results.

### Changes that can affect existing clients

- **`sort=priority` is reversed.** `priority` now sorts from lowest to highest, and `-priority`
  puts the highest priority first, as `-urgency` puts the most urgent first and as Tasks' own
  `sort by priority` does. A client that sent `sort=priority` to get the highest first should
  send `sort=-priority`.
- **MCP tool errors are JSON.** A failed tool call is still an `isError` result, but its text is
  now `{"message": "…", "errorCode": 40930}`, not the bare message, so an agent can tell a stale
  id (list again) from a missing heading (fix the request). REST errors are unchanged.
- **Tasks written under a heading go before its first subheading.** Create, and the new move,
  put the task after the heading's own lines. In 1.0.0 a task went to the end of the last
  subsection, so in a daily note whose `Tasks` heading holds `Morning` … `Evening`, it landed
  under `Evening`.
- **`task_list` returns 25 tasks by default over MCP**, down from 100, and every MCP result is
  compact JSON. REST keeps its default of 100.

### Added

- **Summary:** `GET /tasks/summary/` and `task_summary` count the tasks matching the list
  filters (`total`, `open`, `overdue`, `dueToday`), optionally grouped by `status`, `priority`,
  `path`, `folder`, `tag` or `heading`.
- **Move:** `POST /tasks/{id}/move/` and `task_move` move a task with its nested lines to another
  note, a daily note or a heading. A move across notes never loses or duplicates a line without
  saying so (`409`, `40930` or `40934`).
- **Batch:** `POST /tasks/batch/` and `task_batch` run up to 100 create, update, toggle, move
  and delete operations in order, with one result per operation and `stopOnError`. A batch waits
  for Tasks to index once, about 2 seconds at most.
- **List filters:** `open`, `excludeStatus`, `excludeTag`, `excludePath`, `heading`,
  `recurring`, `noDate`, `blocked` and `blocking`; date ranges for `created`, `done` and
  `cancelled`, and `happensBefore`, `happensAfter` and `happensOn`. `path` takes several
  prefixes.
- **Relative dates:** every date filter, `dates.*` on create and update, and `dailyNote` accept
  `today`, `yesterday`, `tomorrow`, `+3d` or `-1w`. Responses always give `YYYY-MM-DD`.
- **Sorting:** by `created`, `done`, `cancelled`, `happens`, `urgency`, `status` and
  `description`.
- **Dependencies and urgency:** tasks carry Tasks' `urgency` score. A single task lists
  `blockedBy`, `blocking` and `missingDependencies`.
- **Smaller results:** `fields` picks the task fields to return. List responses carry
  `nextOffset` for the next page, and an MCP result too long for the client comes back cut to
  whole tasks with `truncated: true`.
- **Error codes:** `40934` (a move left both copies in the vault) and `50030` (a batch operation
  failed for another reason).
