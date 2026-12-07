# local-rest-api-tasks: requirements

An Obsidian plugin that extends the Local REST API plugin with endpoints and MCP tools for
listing, reading and managing tasks from the Obsidian Tasks plugin.

It is a separate plugin by design. It calls the host's `getAPI()` and registers its routes and
MCP tools through the returned handle. The host serves them on its own port, certificate and
API key, and the MCP tools are served by the host's own MCP endpoint (`/mcp`) next to its
built-in tools (`vault_read`, `search_query`, `tag_list`, …). That is not the `obsidian` MCP
server configured in Claude Code, a separate server whose `obsidian_*` tools call the REST API.

## Environment

| Thing | Value |
|---|---|
| Host plugin | `obsidian-local-rest-api` ≥ 5.4.0 (extension API 4); developed against 5.6.0 |
| Tasks plugin | `obsidian-tasks-plugin`, developed against 8.6.0, emoji task format |
| Reference | https://github.com/coddingtonbear/obsidian-local-rest-api-sample-api-extension (branch `master`) |
| Development vault | `OBSIDIAN_VAULT`, or the path in the git-ignored `.local/vault-path` |
| Deploy target | `<vault>/.obsidian/plugins/local-rest-api-tasks/` (`main.js`, `manifest.json` only) |
| Toolchain | Node 22 or later (CI uses 22; developed on 26), npm |

Plugin loaders such as `lazy-plugins` can load the host and Tasks after this plugin, so it must
register whenever the host announces itself.

## Global Guidelines

- Follow the `coding-standards` skill for every code change.
- TypeScript, strict mode. esbuild bundle, jest + ts-jest + supertest, as in the sample.
- Depend on `obsidian-local-rest-api` as a dev dependency and keep its peer dependencies
  (`obsidian`, `zod`, `@types/express`) installed.
- Request the lowest extension API version that covers what is used: 4, for `addState`
  (host 5.4.0). npm publishes `obsidian-local-rest-api` only up to 5.3.0 (API v3 types);
  its `getAPI()` only checks `host.apiVersion >= requested`, so it works with the 5.6.0 host.
  `src/extensionState.ts` types `addState` locally.
- All access to Tasks plugin internals (`plugin.getTasks()`, `plugin.getState()`, status
  settings) goes through `src/tasksSource.ts` only, with feature detection. Nothing else may
  touch the Tasks plugin object.
- REST routes and MCP tools call the same service functions. No logic is duplicated between them.
- Write test first for every pure module (ids, filters, serializer, writer, DTO mapping).
- The extension enforces no vault policy guards. Clients decide where they may write.
- Never replace a whole file to change a task. Edit lines inside `app.vault.process()`.
- Errors return JSON `{ message, errorCode }` in the host's scheme, with a fitting status code:
  400 bad input, 404 unknown task or file, 409 stale task, 503 Tasks plugin missing or cache cold
  (with `Retry-After`). The task sections below name errors by their original snake_case names;
  Task 8's table maps each to its numeric code (`stale_task_id` → `StaleTaskId`, 40930).
- MCP tools are named `task_*` since Task 8; earlier sections use the original `tasks_*` names.

## Verification & Definition of Done

Before marking any task complete, the following must pass in the repo root:

- `npm run typecheck`: no type errors
- `npm test`: all tests pass
- `npm run build`: build succeeds
- `npm run format:check`: Prettier reports no changes (run `npm run format` to fix)

From Task 1 on, also:

- `npm run deploy` copies the build into the vault plugin folder without error.

Task 10 adds the manual checks listed in its section.

## Design

### Module layout

```
src/
  main.ts            lifecycle: wait for the host, getAPI(), unregister on unload
  context.ts         what routes and MCP tools receive: app, tasksSource, today(), settings()
  settings.ts        extension settings and their defaults
  settingTab.ts      the settings tab
  tasksSource.ts     wraps the Tasks plugin: getTasks(), getState(), statuses, global query, toggle
  taskDto.ts         maps an internal Task to the stable JSON shape
  taskId.ts          encodes and decodes task ids
  taskApiError.ts    error carrying HTTP status, error code and optional Retry-After
  taskQuery/         list query: parseTaskQuery, dateRangeParams, matchTask, happensDates,
                     compareTasks, globalQuery, filterTasks, selectTasks,
                     pickTaskFields, summarizeTasks
  inputValidation.ts shared zod pieces (dateExpression, booleanFlag) and parseOrThrow → 400
  relativeDate.ts    resolves today, tomorrow, +3d, -1w against a given today
  taskInput.ts       create/update/move/delete input schemas, shared by REST and MCP
  batchInput.ts      the batch schema, built from taskInput's, and its whole-batch check
  taskDependencies.ts  blocked/blocking index for filters, blockedBy/blocking links for the detail
  resolveTask.ts     readiness checks and task/note/status lookups shared by reads and writes
  readTasks.ts       list/get/statuses/note tasks, used by routes and MCP
  serializer.ts      builds emoji-format task lines and reads a line's layout
  writer.ts          pure line functions: locate a task line by hash, read, replace, insert
  noteStructure.ts   where a new line goes (heading sections) and which lines nest under a line
  dailyNotes.ts      daily note path from the Daily Notes core plugin settings
  waitForCachedTasks.ts  waits (≤ 2 s) for the Tasks cache to index lines just written
  writeTasks/        createTask, updateTask, toggleTask, moveTask, deleteTask, batchTasks,
                     noteTarget (path/dailyNote/heading rules), noteWrite; used by routes and MCP
  routes.ts          REST
  mcp/               MCP tools: readTools, writeTools, toolParts, fitToBudget, index (registerMcp)
  openApi/           OpenAPI description: components, paths, index (registerOpenApi)
  extensionState.ts  the state published in GET / through addState
scripts/
  deploy.mjs         copies main.js + manifest.json to the vault plugin folder
  version-bump.mjs   run by npm version: syncs manifest.json and versions.json
.github/workflows/release.yml  verify, build, draft release: folder zip, main.js, manifest.json
```

### Task id

`base64url(path) + ":" + line + ":" + hash8`, where `hash8` is the 8 hex chars of a 32-bit FNV-1a
hash of the original line text. A stale id is detected when the hash no longer matches.
Anywhere a task id is accepted, a Tasks `🆔` value (`[A-Za-z0-9_-]+`, never containing `:`) is
accepted too and looked up by that field.

`line` is 1-based everywhere in this API. The Tasks plugin's `lineNumber` is 0-based; the adapter
converts.

### Task JSON shape

```json
{
  "id": "…",
  "path": "Folder/Note.md",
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
  "taskId": "abc123",
  "dependsOn": [],
  "blockLink": null,
  "heading": "Tasks",
  "raw": "- [ ] Buy milk #errand 📅 2026-12-06"
}
```

Dates are `YYYY-MM-DD` or `null`.

### Write rules

1. Inside `vault.process`, check that the line at `line` still hashes to `hash8`.
2. If not, search the file for the exact original text. One match → use it. None or several → 409.
3. Marking a task done always goes through Tasks `apiV1.executeToggleTaskDoneCommand(line, path)`,
   so recurrence (the result can be two lines) and `✅` dates match the editor.
4. Other field edits re-serialize the task with `serializer.ts`. Keep indentation and the list
   marker (`-`, `*`, `1.`).

### REST API

| Method | Route | Purpose |
|---|---|---|
| GET | `/tasks/` | List with filters, sort, paging |
| GET | `/tasks/{id}` | One task with context (heading, parent, child tasks) |
| POST | `/tasks/` | Create |
| PATCH | `/tasks/{id}` | Change fields |
| POST | `/tasks/{id}/toggle` | Same as clicking the checkbox |
| DELETE | `/tasks/{id}` | Remove the line |
| GET | `/tasks/statuses` | Configured statuses |
| GET | `/vault/{path}/tasks/` | Tasks in one note (vault subresource) |

### MCP tools

| Tool | Annotation |
|---|---|
| `tasks_list`, `tasks_get`, `tasks_statuses` | `readOnlyHint` |
| `tasks_create`, `tasks_update`, `tasks_toggle` | none |
| `tasks_delete` | `destructiveHint` |

### Out of scope for now

- The Tasks query language (`query=` with the Tasks DSL). It needs the internal `Query` class.
- A fallback parser for when the Tasks plugin is not installed.
- A streamable "tasks changed" event.
- Until Task 8: adding the Tasks global filter to new tasks (none by default), and setting `➕`
  on create from Tasks' `setCreatedDate` (off by default); clients send `dates.created`.
- Still out of scope after Task 10: the Tasks query DSL (Tasks' `apiV1` exposes no query, only
  the line modals and the toggle), and change events.

### Shared rules for Tasks 11–17

Every feature lands in REST, MCP, OpenAPI and README together:

- One service function in the existing modules (`taskQuery/`, `readTasks.ts`, `writeTasks/`)
  serves both the route and the tool. Nothing is duplicated between them.
- A new list parameter is added to `taskQueryParamsSchema`, to `listTasksInputSchema` in
  `mcp/readTools.ts` (arrays rather than comma-separated strings), to the OpenAPI list
  parameters (the existing test checks the keys match) and to the README parameter table.
- A new route gets an OpenAPI path, a README row with a curl example, and its MCP tool in the
  README tool table. New error codes join `TaskErrorCode`, the OpenAPI responses and the README
  error table.
- Changes stay additive: no existing parameter, field or error code changes meaning, so 1.0.0
  clients keep working. New task JSON fields are added to the Task JSON shape above.
- Anything read from the Tasks plugin goes through `tasksSource.ts`, feature-detected, and an
  absent member gives `null` rather than an error.


## Task 1: Scaffold the extension plugin from the sample (lifecycle, build, deploy script)

- `package.json`, `tsconfig.json`, `esbuild.config.mjs`, `jest.config`, `manifest.json`
  modelled on the sample. Plugin id `local-rest-api-tasks`, name "Local REST API: Tasks",
  `isDesktopOnly: true`.
- Scripts: `dev`, `build` (typecheck then production bundle), `typecheck`, `test`, `deploy`.
- `deploy` copies `main.js` and `manifest.json` to the deploy target. The vault path comes from
  an env var (`OBSIDIAN_VAULT`) with the vault above as the default.
- `main.ts` lifecycle:
  - On load, register if the host is enabled, and on every `obsidian-local-rest-api:loaded`
    event. Each registration first calls `unregister()` on the old handle.
  - On `ApiVersionUnsupportedError`, show a `Notice` naming requested and installed versions.
  - On unload, `unregister()`.
- Register one placeholder route `GET /tasks/health` returning `{ ok: true }`, removed or
  replaced in Task 3.
- A test with a mocked handle shows that registration and unregister are called.

## Task 2: Tasks source adapter, task DTO and task ids

- `tasksSource.ts`: find the Tasks plugin through `app.plugins.plugins['obsidian-tasks-plugin']`.
  Expose `state()` (`unavailable` | `cold` | `warm`), `tasks()`, `statuses()`, and
  `toggle(line, path)` via `apiV1`. Detect each needed member, and report `unavailable` if any
  is missing.
- The adapter looks the Tasks plugin up on every call, so a Tasks plugin that loads (or reloads)
  after this one is picked up without re-registering anything.
- `statuses()` reads `statusSettings` from the Tasks plugin's `loadData()` (core + custom), and
  falls back to Tasks' default Todo/Done pair when the settings hold none.
- `taskDto.ts`: map the internal task object to the JSON shape above. Dates as `YYYY-MM-DD`.
  Priority as `highest|high|medium|none|low|lowest`.
- `taskId.ts`: encode and decode, round-trip tested, paths with unicode, spaces and `/` included.
- Unit tests use fixture objects that copy the shape of real Tasks objects.

## Task 3: Filters and read routes (list, get, statuses, vault subresource)

- `GET /tasks/` filters: `status` (type or symbol, comma list), `path` (prefix), `tag`, `text`
  (case-insensitive substring), `priority`, `due`/`scheduled`/`start` with `Before`/`After`/`On`
  suffixes (e.g. `dueBefore=2026-12-31`), `overdue=true`, `hasDate=due|scheduled|start`.
- `respectGlobalQuery` (default `true`) applies the path exclusions in the Tasks global query
  (`path does not include …` lines). Other global query lines are ignored and listed in the
  response as `ignoredGlobalQuery`.
- `sort` (`due`, `scheduled`, `priority`, `path`, comma list, `-` prefix for descending),
  `limit` (default 100, max 1000), `offset`. Response: `{ total, offset, limit, tasks }`.
- `GET /tasks/{id}`: 400 for a malformed id, 404 if the note is gone or a Tasks id is unknown,
  409 if two tasks share a Tasks id. A location id whose line no longer hashes to its `hash8` still
  resolves when exactly one task in the same note has that hash (the line moved); otherwise 409
  `stale_task_id`. The response adds `parentTask` (closest parent task or null) and `childTasks`.
- `ignoredGlobalQuery` is always present (empty when nothing was ignored or the global query was
  not applied).
- `GET /tasks/statuses`, `GET /vault/{path}/tasks/`.
- Cold cache or missing Tasks → 503.
- supertest tests against an express app with the mocked handle.

## Task 4: Read-only MCP tools

- `tasks_list`, `tasks_get`, `tasks_statuses` with zod input schemas that mirror the REST
  parameters, and `readOnlyHint`.
- Tool descriptions say what ids look like and that ids go stale after an edit.
- Tests call the registered callbacks directly.
- Tools use the definition form of `addMcpTool` (API v3) and return compact JSON as one text
  block. A `TaskApiError` becomes an `isError` result with the text `<code>: <message>`, so
  the model can recover; any other error is thrown.
- `tasks_list` takes typed arguments (arrays, booleans, numbers), converts them to the REST query
  parameters (arrays joined with commas) and runs them through `parseTaskQuery`, so REST and MCP
  share one set of filter rules.

## Task 5: Line writer with conflict detection, and toggle

- `writer.ts` implements the write rules above, as pure functions over file text plus a thin
  `vault.process` wrapper.
- `POST /tasks/{id}/toggle` uses `tasksSource.toggle`. Return the updated task(s); a recurring
  task returns both the completed and the new task.
- Tests: moved line found by text, duplicate text → 409, deleted line → 409, recurrence
  producing two lines, CRLF files kept as CRLF.
- `hashLine` ignores a trailing `\r`: the Tasks plugin splits notes on `\n` alone, so its
  `originalMarkdown` keeps the `\r` of CRLF notes, while the writer compares line content.
- Only the located task line is ever passed to Tasks' toggle command, which would otherwise turn a
  plain line into a task. Its result has 0 lines (`🏁 delete`), 1 line, or 2 (recurrence),
  joined with `\n`; each new line keeps the replaced line's line break.
- The Tasks cache re-indexes after the write, so a write responds with
  `{ written: [{ id, line, raw }], tasks: TaskDto[] }`: `written` always lists the new lines with
  fresh ids; `tasks` holds their full JSON once the cache has indexed them, waiting up to 2 s, and
  may be shorter if it has not.

## Task 6: Create, update and delete routes

- `serializer.ts`: emoji format in the order Tasks 8.6 writes it (its `TaskLayoutComponent`
  order): description, `🆔`, `⛔`, priority, `🔁`, `🏁`, `➕`, `🛫`, `⏳`, `📅`, `❌`, `✅`, block
  link. Indentation, list marker and a Markdown hard break are kept. Round-trip tests use the field
  patterns found in the vault, with neutral descriptions. Lines whose fields are out of that order
  are reordered on update, as Tasks itself does when it edits a line.
- `POST /tasks/`: body `path` or `dailyNote: YYYY-MM-DD`, optional `heading` (default `Tasks`
  in daily notes, end of file otherwise), `description`, dates, `priority`, `recurrence`, `tags`,
  `status`. A missing heading → 400. A missing daily note → 404 (no note creation).
- `PATCH /tasks/{id}`: partial fields. A change to a DONE-type status goes through toggle.
- `DELETE /tasks/{id}`: 409 if the task has subtasks, unless `?cascade=true`.
- Daily note path comes from the Daily Notes core plugin settings (e.g. `Journal/YYYY-MM-DD.md`).
- Bodies are JSON (`Content-Type: application/json`, parsed by the host). Field names mirror the
  task JSON: `status` is a symbol, `dates` an object of `YYYY-MM-DD` or `null`, `onCompletion`
  `keep|delete`, `taskId`/`dependsOn` Tasks ids. Unknown fields → 400 `invalid_body`. `POST`
  answers 201. Write responses are `{ written, tasks }` as in Task 5; `DELETE` answers
  `{ deleted: [{ line, raw }] }`.
- `status` must be a configured status symbol, else 400 `unknown_status`.
- `POST` writes a top-level `- [ ]` line after the last non-blank line of the heading's section
  (subsections included; since Task 21, before the first subheading) or of the note. Headings
  match case-insensitively, a leading `#` run in the input is ignored, and frontmatter and fenced
  code are skipped. `tags` are appended to the
  description unless it already holds them.
- `PATCH` reads the task's current fields from the Tasks cache, applies the change, re-serializes
  and writes it only if the note's line still hashes to the cached one. `null` clears a field.
  Completing (target type DONE, current not) serializes the other changes, then toggles that line,
  again and again while one line comes back without the requested symbol (Task 10: the user's
  cycle is todo → in progress → done). A status seen twice, or a recurrence pair without the
  symbol → 409 `status_not_reachable`, note untouched (a `🏁 delete` task's line is removed, as in
  the editor). Reopening (current DONE, target not)
  drops `✅` unless the change sets `dates.done`. Other status changes only change the symbol.
- `DELETE` counts the lines nested under the task by indentation (tab = 4 columns), trailing
  blank lines excluded: any nested line → 409 `task_has_subtasks` unless `cascade=true`, which
  removes them too. `cascade` other than `true|false` → 400 `invalid_query`.
- The daily note path comes from the Daily Notes core plugin's `folder` and `format` (formatted
  with Obsidian's moment); without those settings, Obsidian's defaults (vault root, `YYYY-MM-DD`).
- Dates are checked to be calendar dates (`2026-02-30` → 400), in the list query too.

## Task 7: Write MCP tools

- `tasks_create`, `tasks_update`, `tasks_toggle`, `tasks_delete` over the same service functions.
- `tasks_delete` has `destructiveHint`.
- MCP treats a tool that is not read-only as destructive unless told otherwise, so create, update
  and toggle set `destructiveHint: false` explicitly; all four set `openWorldHint: false`.
  (Toggle can still remove a `🏁 delete` task's line, as the checkbox does; its description says so.)
- Input schemas come from `taskInput.ts` (`createTaskInputSchema.shape`, `{ id, ...update shape }`),
  whose fields carry the descriptions, so REST and MCP validate alike. `tasks_delete` takes
  `cascade` as a boolean, passed on as the REST query value.
- `mcp/` is a folder: `readTools.ts`, `writeTools.ts`, `toolParts.ts` (shared id argument, id
  description, `runTool`, `toQueryParams`) and the front door `index.ts` with `registerMcp`.

## Task 8: Refactor into a generic, publishable Local REST API extension that follows the host's conventions

Goal: anyone running Obsidian Local REST API (https://github.com/coddingtonbear/obsidian-local-rest-api)
and Obsidian Tasks can install this extension and get task support that reads like a built-in part
of the host. Nothing in the shipped code, scripts or docs may depend on this vault.

### Generic, not tied to one vault

- A settings tab (`PluginSettingTab`) with the daily note default heading (default `Tasks`). Load
  and save through `loadData`/`saveData`; routes read the current value through the context.
- Respect the Tasks settings any vault may use, with tests:
  - `globalFilter`: a created task gets the filter if its description lacks it, else Tasks would
    not see the line as a task.
  - `removeGlobalFilter` only hides the filter when Tasks renders; `description` still holds it,
    so an update keeps it. A test pins this down.
  - `setCreatedDate`: a created task gets `➕ today` unless `dates.created` is given.
  - Read them through `tasksSource.ts`, feature-detected like the other settings.
- `scripts/deploy.mjs` has no built-in vault path: it takes `OBSIDIAN_VAULT`, or the path in the
  git-ignored `.local/vault-path`, and fails with a clear message when neither is set.
- No personal paths, names or note conventions in `src/`, `scripts/`, `mocks/`, README or
  `manifest.json`. Move vault-specific facts in `requirements.md` (the Environment table, the
  daily note convention) into a "Development vault" note marked as an example, or into `.local/`.
- Delete the stale `GET /tasks/health` mention, if any is left, and any other leftovers of the
  first scaffold.

### Follow the host's conventions

- Before changing anything, read the host's source at the release this extension targets
  (routes, error handling, MCP tool definitions, OpenAPI) and record the conventions below in
  this section, with the version they were read from.
- Recorded from Local REST API 5.6.0 (upstream release, extension API 4; npm 5.3.0 documents
  API 3):
  - REST errors are `{ message, errorCode }`; the status is `errorCode / 100`. Codes are grouped
    in tens per feature area (`4005x` patch headers, `4046x` events, `4092x` move). The task
    area takes the unused `x3x` block, listed below.
  - REST success: 201 with a JSON body when something is created (event listeners), else 200.
  - MCP tool names are `<area>_<verb>`, mostly singular (`vault_read`, `tag_list`,
    `command_execute`, `active_file_get_path`). Every tool states all four annotation hints.
    Results are pretty-printed JSON text (`JSON.stringify(data, null, 2)`).
  - Built-in tools throw on failure, and the SDK turns the error message into an `isError`
    result; the extension docs recommend returning `isError` from definition-form tools for
    recoverable failures. Both reach the client as `isError` with plain message text.
  - Tasks keeps the global filter in `description` and strips it only when rendering; its edit
    modal prepends the filter on save (`addGlobalFilterOnSave`).
- Task error codes:

  | Code | Name | Status meaning |
  |---|---|---|
  | 40030 | InvalidQuery | list query or delete options invalid |
  | 40031 | InvalidTaskId | neither a task id nor a Tasks id |
  | 40032 | InvalidBody | create/update body invalid |
  | 40033 | UnknownStatus | status symbol not configured in Tasks |
  | 40034 | HeadingNotFound | create: heading missing in the note |
  | 40430 | NoteNotFound | note does not exist |
  | 40431 | TaskNotFound | no task has that Tasks id |
  | 40930 | StaleTaskId | task line changed since the id was issued |
  | 40931 | AmbiguousTaskId | several tasks share the Tasks id |
  | 40932 | StatusNotReachable | toggle does not reach the requested done status |
  | 40933 | TaskHasSubtasks | delete without cascade on a task with nested lines |
  | 50330 | TasksUnavailable | Tasks plugin missing or unsupported |
  | 50331 | TasksCacheCold | Tasks still indexing (`Retry-After`) |

- Errors: answer in the host's shape, `{ message, errorCode }`, with numeric codes in its
  scheme (HTTP status × 100 + a running number, e.g. `40901`). Keep one table mapping each code
  to its name and meaning in `taskApiError.ts`, and document it. MCP tool errors use whatever text
  form the host's own tools use.
- MCP tool names follow the host's `<area>_<verb>` pattern with a singular area (`vault_read`,
  `tag_list`, `command_execute`): `task_list`, `task_get`, `task_status_list`, `task_create`,
  `task_update`, `task_toggle`, `task_delete`. Titles, descriptions and annotations in the host's
  style.
- REST success codes and bodies: compare with the host's write routes and record the decision.
  Keep returning the written lines with fresh ids, since clients need them for the next call.
- Keep `/tasks/…` and `/vault/{path}/tasks/` unless the host's conventions say otherwise.
- Update every test, the requirements sections above and Task 10's checks to the new names
  and codes. This is a breaking change for any client written against Tasks 3–7.

### Publishable

- Package it like the sample extension and the Obsidian sample plugin: `LICENSE` (MIT, as the
  sample), `versions.json`, a `version-bump.mjs` script wired to `npm version`, and a GitHub
  Actions workflow that builds, runs the verification and attaches `main.js` and `manifest.json`
  to a release on a version tag.
- `manifest.json` and `package.json`: description, author and author URL as the user chooses
  (no e-mail), `minAppVersion`, license, repository. The plugin id stays `local-rest-api-tasks`.
- State which host and Tasks versions it needs: the extension API version it requests, the host
  release that first ships it, and the Tasks members it relies on. Show these in the Notice the
  plugin raises when the host is too old, and in README (Task 9).
- Creating the GitHub repository, pushing and publishing a release are the user's steps; this
  task only prepares the files.

### Decisions made while building it

- Stale ids stay 409 (`StaleTaskId`). The host's 412 belongs to its `If-Match` header; a task
  id is not a request precondition.
- Tool errors keep returning `isError` results, now with the plain message text.
- `idempotentHint` is `false` for all write tools: repeating a call meets a stale id or adds a
  second task.
- The settings tab has one setting, the daily note heading; Tasks' own settings (global filter,
  created date) are read from Tasks, not duplicated.
- Required host: 5.3.0 (`MINIMUM_HOST_VERSION`, named in the Notice), the first release whose
  published package documents extension API 3. Task 9 raised it to 5.4.0 for API 4.
- `manifest.json`/`package.json` keep the author `HighPriest` until the user chooses otherwise;
  no `repository` field until the GitHub repository exists. `minAppVersion` stays `1.13.1`.
- `npm version` drives `scripts/version-bump.mjs`. Release tags are `v/<version>` (the user's
  scheme since 1.1.0; `.npmrc` sets npm's tag prefix to `v/`). The workflow runs on `v/*` tags,
  refuses one that does not name the manifest version, and creates a draft release titled with
  the version. Its assets are `<id>-<version>.zip`, holding the `<id>/` folder
  (main.js, manifest.json, styles.css if one exists) to extract into `.obsidian/plugins/`, plus
  main.js and manifest.json on their own for BRAT and manual installs (added after Task 10, at
  the user's request).

### Verification

- The standard Definition of Done.
- A search over `src/`, `scripts/`, `mocks/`, `manifest.json`, `package.json` and README for the
  development vault's path or folder names finds nothing. (The author name is the user's choice.)
- The release workflow passes `actionlint` (or is checked by hand if it is not installed).

## Task 9: OpenAPI description, addState and README

- `addOpenApiDescription` for every route, with request and response schemas.
- `addState`: Tasks availability, cache state, task count, extension version.
- README: install, build, deploy, curl examples for every route, MCP tool list.

Decisions made while building it:

- `addState` needs API 4, which arrived in host 5.4.0. The user chose to require it: the plugin
  requests API 4 and MINIMUM_HOST_VERSION is 5.4.0, so state is always published.
- State is `{ version, tasksPlugin, taskCount }`; `taskCount` is null unless the cache is warm.
  `read()` only counts cached tasks, well inside the host's 100 ms budget.
- The OpenAPI description is written by hand (OpenAPI 3.2, JSON Schema type arrays for null).
  Tests keep it in step with the code: every registered route has a path, the create/update
  bodies and list parameters list exactly the zod schemas' keys, every `$ref` resolves, and
  every error code appears. Errors reference the host's `Error` schema.
- Paths come from the route constants. Both `/vault/{filename}/tasks/` and `/active/tasks/`
  are documented, since the host serves a vault subresource under both.
- If the host refuses the description (a name another extension took), the plugin logs a
  warning and keeps its routes and tools.

## Task 10: Verify in the running Obsidian vault

Manual checks, in addition to the standard verification:

- Reload Obsidian. The plugin loads with no console errors, also when lazy-plugins loads the
  host late.
- `GET /` on the host lists the new routes and state.
- `/openapi.yaml` includes the Tasks paths, components and state, and a viewer such as the
  host's docs page renders them without reference errors.
- curl each route with the API key against a test note.
- The task tools appear on the host's MCP endpoint (`https://127.0.0.1:27124/mcp`, not the
  separate `obsidian` server) and work. The input schemas of the create and update tools list
  every field (their zod schemas use `pipe`, `transform`
  and `default`, which only the real host's JSON Schema conversion exercises).
- Toggle a recurring task in a test note: completed line gets `✅`, new line appears.
- Delete the test note afterwards (with the user's approval).

Found and decided while checking:

- Checked against the running host. The check of a host that loads late rests on
  the unit test. The user saw no console errors.
- `task_update` with `status: "x"` on a todo task gave 40932 in a vault whose cycle passes
  through in progress. The user chose to toggle until the requested status is reached (Task 6
  rule updated).
- The host's JSON Schema conversion reuses schemas through `$ref` (`#/properties/...`); valid,
  left as it is.

## Task 11: Keep MCP results small: compact JSON, paging hints, a size budget and field selection

A `task_list` call with default arguments returned about 4000 lines, which the MCP client
rejected as too long. The cause: 100 tasks a page (the default), pretty-printed by `runTool`
with 2-space indentation, at 30–40 lines a task.

- Compact JSON: `runTool` serializes without indentation, for every MCP tool. REST responses
  are untouched.
- A smaller MCP default page: `task_list` defaults to `limit` 25. REST keeps 100, so REST
  clients see no change. Both keep the 1–1000 range.
- Paging hints: list responses, REST and MCP, gain `nextOffset`: the offset of the next page,
  or `null` on the last page. The tool description tells agents to follow it rather than raise
  `limit`.
- A size budget for MCP read tools: a result stays under a character budget (a named constant,
  about 40,000 characters, roughly 10k tokens). When a `task_list` page would exceed it, the
  tool returns as many whole tasks as fit, in order, and sets `truncated: true`, with
  `nextOffset` pointing at the first task left out. So no call fails as too long, whatever
  `limit` says. At least one task is always returned. For `task_get`, the related-task lists
  are cut from the end and `truncated` is set. `truncated` is `false` when nothing was cut, and
  always `false` in REST, which has no budget.
- `fields`: the top-level task fields to return, comma-separated (an array in MCP), on
  `GET /tasks/`, `GET /vault/{path}/tasks/`, `GET /active/tasks/` and `task_list`. `id` is
  always included. An unknown field is a 400 (`40030`). Without `fields`, every field is
  returned, as now. The tool description suggests it (e.g. `["description", "status",
  "dates"]`). The OpenAPI response schemas note that `fields` can omit properties.
- Tests: with 300 tasks, a default `task_list` returns 25 tasks and `nextOffset: 25`; with long
  descriptions, a page is truncated under the budget, and following `nextOffset` visits every
  task exactly once.

## Task 12: Exclusion, open/closed, heading and recurrence filters

Status filtering exists (`status=`). This task adds what you need to combine with it.

- `open`: `true` keeps tasks whose status type is `TODO` or `IN_PROGRESS`, which covers custom
  statuses of those types. `false` keeps `DONE`, `CANCELLED` and `NON_TASK`. Reuse the closed
  set `matchTask.ts` already uses for `overdue`.
- `excludeStatus`, `excludeTag`, `excludePath`: the negations of `status`, `tag` and `path`, with
  the same matching rules (type, name or symbol; nested tags; path prefix). A task is dropped if
  it matches any listed value.
- `path` accepts a comma-separated list of prefixes; any matches. A single prefix behaves as it
  does today.
- `heading`: case-insensitive exact match on the task's `heading`, comma-separated, any matches.
- `recurring`: `true` keeps tasks with a recurrence, `false` those without.
- `noDate`: dates a task must not have (`due`, `scheduled`, `start`), the opposite of `hasDate`.
  Listing the same field in both is a 400 (`40030`).
- Test first: `parseTaskQuery.test.ts` and `matchTask.test.ts` for each parameter, including the
  combination with `status`.

Decisions made while building it:

- `path`, `excludePath` and `heading` are not comma-separated, because folder names and headings
  can contain commas, and splitting would change what an existing `path=Work, Home/` request
  matches. Over REST, repeat the parameter (`?path=Work/&path=Home/`, OpenAPI `style: form,
  explode: true`). In MCP they are arrays, and `path` still takes a single string too.
- MCP arrays now reach the query parser as arrays, so each value is taken whole (`tag: ["a,b"]`
  is one tag). A comma-separated REST parameter also takes repeated values, each one whole, where
  it answered `400` before.
- `open` is the complement of the closed set (`DONE`, `CANCELLED`, `NON_TASK`), the same test
  `overdue` uses, so a status of type `EMPTY` counts as open.

## Task 13: Every date field in filters and sorting, `happens`, and relative dates

- Date range filters (`…Before`, `…After`, `…On`) for `created`, `done` and `cancelled`, next to
  the existing `due`, `scheduled` and `start`. Generate the parameters from one list of fields,
  not by hand, in zod, MCP and OpenAPI alike.
- `happensBefore`, `happensAfter`, `happensOn`: as in Tasks, a task matches when any of its
  `due`, `scheduled` or `start` dates is in the range.
- `hasDate` and `noDate` accept all six fields.
- Sort keys `created`, `done`, `cancelled`, `happens` (the earliest of due, scheduled and start),
  `status` (Tasks' order: in progress, todo, done, cancelled, non-task) and `description`
  (case-insensitive). Undated tasks stay last, as they do now.
- Relative dates: every date filter also accepts `today`, `yesterday`, `tomorrow` and `±N` days
  or weeks (`+3d`, `-1w`), resolved against `context.today()`. So do `dates.*` and `dailyNote` on
  create and update, so an MCP client can say "due tomorrow" without working out the date. The
  response always carries the resolved `YYYY-MM-DD`. Anything else is a 400, as now.
- `parseTaskQuery` takes `today` as an argument; the relative-date parser is a pure module with
  its own tests.

Decisions made while building it:

- The zod schemas stay static, and accept a date expression (`dateExpression` in
  `inputValidation.ts`). The host turns them into the MCP tools' JSON Schema, so a schema bound
  to today could not be built there. `parseTaskQuery`, `parseCreateTaskInput` and
  `parseUpdateTaskInput` take `today` and resolve the expressions after parsing.
  `dateExpression` replaces `isoDate`. OpenAPI input dates drop the `YYYY-MM-DD` pattern, and
  response dates keep it.
- `taskQuery/dateRangeParams.ts` lists the range parameters with their descriptions, and the zod
  schema, the MCP arguments and the OpenAPI parameters are built from it. Sort keys are listed
  from `SORT_FIELDS` the same way.
- Tasks 8.6 has an `ON_HOLD` status type. The `status` sort follows Tasks' own order: in progress,
  todo, on hold, done, cancelled, non-task, empty, then any type it does not know. `open` counts
  on hold as open, since it is not in the closed set.

## Task 14: Dependencies and urgency (blocked/blocking filters, urgency sort, detail links)

- `blocked`: `true` keeps open tasks with a `dependsOn` id that names an open task. `blocking`:
  `true` keeps open tasks with a `taskId` that an open task depends on. Both use Tasks'
  definitions (`Task.isBlocked`/`isBlocking`), computed from the DTOs over all tasks, before
  the global query and other filters, so one excluded task can still block another. `false`
  inverts each filter.
- `urgency` joins the task JSON: Tasks' own score (`Task.urgency`), read through `tasksSource.ts`,
  `null` when the installed Tasks has no such member. It is the only field not computed by this
  plugin, so tests use the fake Tasks plugin's value.
- Sort key `urgency`. Write `-urgency` for Tasks' default order, most urgent first.
- `GET /tasks/{id}/` and `task_get` add `blockedBy` (tasks this one depends on, open or not) and
  `blocking` (tasks that depend on this one). Entries are task DTOs, without their own detail
  fields. A `dependsOn` id with no matching task is listed in `missingDependencies`.

Decisions made while building it:

- `src/taskDependencies.ts` holds the dependency rules: `indexDependencies` for the filters
  (built once per list from every task) and `linkDependencies` for the detail view. "Open" is
  `isOpenTask` in `taskDto.ts`, Tasks' own `isDone` negated (done, cancelled and non-task are
  closed), and `overdue` and `open` use it too.
- `urgency` is passed through unrounded. Tasks rounds it only for display (`toFixed(2)`), and
  sorting on a rounded value could order near-ties differently from Tasks.
- `matchesTaskQuery` takes a `MatchContext` (`today` and the dependency index) in place of
  `today`.
- The MCP budget for `task_get` keeps the same number of tasks in each of `childTasks`,
  `blockedBy` and `blocking`, the most that fits.

## Task 15: Task summary with counts and grouping

- `GET /tasks/summary/` and MCP `task_summary` (read-only) take the list filters, without
  `sort`, `limit`, `offset` and `fields`, and answer
  `{ total, open, overdue, dueToday, groups, ignoredGlobalQuery }`.
- `groupBy`, optional: `status`, `priority`, `path`, `folder` (the note's parent folder), `tag`
  or `heading`. `groups` is `[{ key, count }]`, sorted by count descending then key. A task with
  several tags counts once per tag. Tasks without a key (no tag, no heading) are grouped under
  `key: null`. Without `groupBy`, `groups` is `[]`.
- `status` groups are keyed by status name, and each group also carries its `type` and
  `symbol`.
- It uses the same selection code as `listTasks`, with no second filter path.
- The route is registered before `/tasks/{id}/`, so `summary` is never read as an id. Add a
  test for this, as `statuses` has.

Decisions made while building it:

- `parseTaskQuery.ts` splits the list query into `TaskFilter` (the filters and
  `respectGlobalQuery`) and `TaskQuery`, which adds `sort`, `fields`, `limit` and `offset`.
  Both parameter schemas, `taskQueryParamsSchema` and `taskSummaryParamsSchema`, spread one
  filter shape and share the `hasDate`/`noDate` check. The matcher is renamed
  `matchesTaskFilter`.
- `filterTasks` is the one selection path: `selectTasks` sorts and pages its result, and the
  summary counts it.
- `overdue` and `dueToday` count open tasks only, as the `overdue` filter does.
  `isOverdueTask` moved to `taskDto.ts` for both.
- `folder` is the path up to and including its last `/`, or `/` for a note at the vault root.
- Ties on count sort by key with `localeCompare`, with `null` last.
- The summary also answers `truncated` (always `false` over REST), because a `groupBy=path`
  over a large vault can exceed the MCP budget. `task_summary` then keeps the largest groups
  that fit.

## Task 16: Move a task to another note or heading

- `POST /tasks/{id}/move/` and MCP `task_move`, body `{ path | dailyNote, heading? }`, with the
  same target rules and errors as create: a daily note must exist, and without a heading a task
  goes under the daily note heading in a daily note, else at the end of the note.
- The task line and its nested lines move together. They are re-indented so that the task is
  top-level at the target, with nested lines keeping their relative depth. The text is otherwise
  byte for byte the same; nothing is re-serialized.
- A move within one note is one `vault.process` call. Across notes: check the source (write
  rules 1–2), insert at the target, then remove from the source with the same check. If the
  removal fails, undo the insert and answer `409`, so a line is never lost or duplicated. If the
  undo also fails, the error says where both copies are.
- The response is `{ written, tasks }` with the task's new id, as other writes.
- Test first in `writer.test.ts` / `noteStructure.test.ts` for the re-indentation, and in a
  `routes.move.test.ts` for same-note, cross-note, daily-note and conflict cases.

Decisions made while building it:

- `outdentLines` in `noteStructure.ts` removes the task line's indent width from every line,
  counting a tab to the next multiple of four columns. It never removes a tab wider than the
  width left to remove, so a nested line stays nested. Blockquote markers (`>`) are not
  indentation and stay.
- `writeTasks/noteTarget.ts` holds the target rules for create and move: `resolveNoteTarget`
  (path or dailyNote, the daily note heading default) and `insertAtTarget` (heading section or
  note end, `40034` for a missing heading). `taskInput.ts` shares the `path`, `dailyNote` and
  `heading` fields between the two schemas.
- Within one note the block is removed first, and the target is found in the remaining text.
- Across notes the source is read with `vault.read` and located with write rules 1–2. Removing
  it later requires the task line and all its nested lines to be unchanged, else `40930`. The
  undo looks for the copy at its inserted index, then for a single exact match elsewhere.
- A copy that cannot be taken back out answers the new code `40934` (`MoveNotUndone`), with
  both locations in the message.
- `tasks` in the answer lists the moved lines that were Tasks tasks at the source, so
  `finishTaskWrite` does not wait out its 2 s timeout for plain nested lines.

## Task 17: Batch operations

- `POST /tasks/batch/` and MCP `task_batch` (`destructiveHint`: it can delete). The body is
  `{ operations: [...], stopOnError? }`, at most 100 operations. Each one is
  `{ op: "create" | "update" | "toggle" | "delete" | "move", … }`, with the arguments of the
  single route (`id` plus its body or query), validated by the existing schemas in
  `taskInput.ts`.
- Operations run in order through the existing `writeTasks/` functions, not one transaction.
  `stopOnError` defaults to `true`; the operations it skips report `skipped`.
- An invalid body as a whole is a 400 and nothing runs. Otherwise the answer is 200,
  `{ results: [{ index, ok: true, written, tasks } | { index, ok: false, error: { message,
errorCode } } | { index, skipped: true }] }`.
- An operation on a task whose line an earlier operation shifted (a recurring toggle adds a
  line, a delete removes one) must still find it. Write rule 2's text search covers this. Test
  it, including two operations on the same note.
- Wait for the Tasks cache once, at the end, not after every operation, so a batch of 100 does
  not take 200 s. Any operation that needs the cache waits for it then.

Decisions made while building it:

- Each write service is split into a write phase (`writeCreateTask`, `writeUpdateTask`,
  `writeToggleTask`, `writeMoveTask`) that returns a `PendingTaskWrite`, and
  `finishTaskWrite`, which waits for the cache. The single routes run both; the batch runs the
  write phases, then finishes all of them at once, in parallel, so a batch waits at most about
  2 s.
- An operation is flat: `{ op, id, ...the single route's body }`, with delete's `cascade` as a
  boolean. `batchInput.ts` builds the operation schemas from `taskInput.ts`'s with
  `.extend`, so MCP clients get the full schema.
- The whole-batch check runs each operation's own parser (`parseTaskKeyOrThrow`,
  `parseCreateTaskInput`, …) and prefixes errors with `operations[i]: `. "Path or dailyNote,
  not both" moved from `resolveNoteTarget` into the create and move parsers for this.
- Before waiting, each written line is found again in its note's final text (write rules 1–2,
  `findHashedLine` in `writer.ts`), so `written` gives ids where the lines end up. A line a
  later operation rewrote keeps its written id and is not waited for.
- An operation can name a task by an id from before the batch even after earlier operations
  shifted it, through write rule 2. A second operation on a line an earlier one rewrote fails
  with `40930`; that is documented rather than worked around.
- A failure that is not a `TaskApiError` is reported in the operation's result with the new
  code `50030` (`OperationFailed`), rather than failing the whole call and hiding what the
  earlier operations wrote.

## Task 18: Verify the new features in the running Obsidian vault

Manual checks, in addition to the standard verification, against a test note (deleted
afterwards with the user's approval):

- A default `task_list` call on the real vault returns compact JSON, at most 25 tasks, and a
  `nextOffset`. A call with `limit: 1000` comes back truncated under the budget, not as an
  error.
- Each new list parameter through curl, and the same filters through `task_list` on the host's
  MCP endpoint, including relative dates and `fields`.
- `urgency` is present and `-urgency` matches the order of a Tasks query block sorted by urgency.
  `blocked`/`blocking` match Tasks' `is blocked`/`is blocking` on a small dependency chain.
- `/tasks/summary/` with each `groupBy`. Its counts agree with `GET /tasks/` totals for the same
  filters.
- Move within a note, across notes and into a daily note, with a nested child line.
- A batch that toggles a recurring task, then updates and deletes another task in the same note.
- `/openapi.yaml` renders the new paths without reference errors. The new MCP tools list their
  full input schemas.

Results of the MCP checks, run on 2026-12-06 through the host's MCP endpoint against the real
vault (6623 tasks), following `.local/mcp-live-test.md` (git-ignored):

- Passed: the default page, paging with `nextOffset`, `limit: 1000` truncated to 68 tasks and
  `fields`; every Task 12 and Task 13 filter, relative dates and the `happens` sort; `blocked`,
  `blocking` and `-urgency` against Tasks query blocks; the summary with each `groupBy`, its
  totals agreeing with `task_list`; a status update through the cycle to done; moves within a
  note, across notes and into a daily note, nested lines included; batch update and delete,
  `stopOnError` and the whole-batch check.
- Failed:
  - `sort=-priority` put the lowest priority first.
  - MCP tool errors gave only the message, so the expected codes (`40030`, `40032`, `40034`)
    could not be checked.
  - A move into the daily note without a heading landed under the last subheading of its
    `Tasks` heading (`Evening`).
  - The batch toggle of a recurring task, with a ` ` → `/` → `x` status cycle, reached in
    progress, not done, so recurrence through a batch was not checked.
- Left as is: a heading indented by one to three spaces counts as a heading for create and move,
  but not for the task's `heading`, which comes from Tasks' `precedingHeader`.

The failures became Tasks 19–22. With those fixed, on 2026-12-07:

- Over MCP: `-priority` puts the high priority first; tool errors carry `errorCode` (`40030`,
  `40034`); a move under a heading lands before its first subheading; a batch that updates a
  recurring task to done writes the done line and the next occurrence, and a toggle in the same
  batch follows the status cycle.
- Over REST (`.local/rest-live-test.mjs`, git-ignored, against the test notes): list paging,
  `fields`, `-priority`, repeated `path`, `excludeTag`, `heading`, `recurring`, relative
  `happensBefore`, the `40030` conflict, the summary agreeing with the list, dependencies, note
  tasks, create before the first subheading, update, toggle, move, `40034`, batch, the `40032`
  batch check and delete all passed.
- `/openapi.yaml` as served by the host: every `$ref` resolves, and all nine task paths are under
  the Tasks tag.

## Task 19: `-priority` puts the highest priority first, as `-urgency` does

Found by the live MCP test (Task 18): `sort=-priority` put the lowest priority first, while
`-urgency` puts the most urgent first and README's own example `sort=due,-priority` means
"highest priority first".

- The `priority` sort key orders by the priority's weight, lowest to highest: `lowest`, `low`,
  `none`, `medium`, `high`, `highest`. `-priority` gives Tasks' `sort by priority` order,
  highest first, as `-urgency` gives Tasks' urgency order.
- This changes the meaning of `sort=priority` for 1.0.0 clients, an exception to the shared
  rules for Tasks 11–17. Tasks 19–21 still ship in a minor release (1.1.0), whose release notes
  name the three changes.

## Task 20: MCP tool errors carry the error code

Found by the live MCP test: a failed tool call answered only the message, so a client could not
tell a stale id (`40930`, list again) from a missing heading (`40034`), while each failed batch
operation already carries its `errorCode`.

- A `TaskApiError` becomes an `isError` result whose text is the JSON `{ message, errorCode }`,
  the shape of a REST error body and of a failed batch operation's `error`. This replaces Task
  8's decision to answer with the plain message text.
- Errors that are not a `TaskApiError` still reach the client through the host, as before.
- This changes the error text 1.0.0 clients see; it ships in the minor release with Task 19.

## Task 21: A task written under a heading goes before the heading's first subheading

Found by the live MCP test: in a daily note whose `# Tasks` heading holds `## Morning` …
`## Evening`, every task created or moved without a heading landed at the end of the last
subsection, under `Evening`.

- Create and move with a heading insert after the last non-blank line of the heading's own
  text, before its first subheading. A heading without subheadings keeps its whole section, as
  now. A missing heading is still `40034`; with no heading, the task still goes to the end of the
  note.
- This moves where 1.0.0 clients' tasks land; it ships in the minor release with Task 19.

## Task 22: The live MCP test plan follows the configured status cycle

`.local/mcp-live-test.md` (git-ignored) assumed a toggle takes a todo task to done. With a
status cycle such as ` ` → `/` → `x`, the batch toggle in step 8.1 only reached in progress,
so recurrence was never tested.

- Step 8.1 completes the recurring task with `update` and `status` set to the done symbol from
  step 0.2, which goes through the Tasks toggle, and toggles another task to check that a toggle
  gives the next status in the cycle.
- Error checks expect the `{ message, errorCode }` text from Task 20, and the daily-note move
  the placement from Task 21.
- Step 0.3 warns that the notes must be pasted without the plan's code-block indentation.

## Task 23: A plugin name the community directory accepts

The Obsidian community submission form rejected the name "Local REST API: Tasks": a plugin name
may use no punctuation but hyphens, plus signs and parentheses
(https://docs.obsidian.md/manifest#name).

- The name is "Local REST API + Tasks", in `manifest.json`, README and the plugin's own messages.
  The id `local-rest-api-tasks` stays, so installed copies and settings are untouched.

## Task 24: Obsidian review findings

The Obsidian community review reported one recommendation and five warnings.

- Release assets get GitHub artifact attestations: the workflow attests `main.js`,
  `manifest.json` and the zip with `actions/attest@v4` before it drafts the release.
- `parseOrThrow` is generic over the schema's output, so it returns a typed value, not `any`
  (`@typescript-eslint/no-unsafe-return`).
- Route handlers return `void` and handle their promise themselves, as Express expects
  (`no-misused-promises`).
- The settings tab declares its setting with `getSettingDefinitions()` (Obsidian 1.13.0), so it
  shows in the settings search. `setControlValue` saves through `parseSettings`, which trims the
  heading and puts back the default for a blank one, as loading does. `display()` is gone:
  `minAppVersion` is 1.13.1.
- `window.setTimeout` replaces `setTimeout`, for popout windows. Jest gets a `window` from
  `mocks/window.ts`.

Decisions made while building it:

- zod stays at 3.25.76, though the review flags GHSA-mrhx-c7xc-m3w5 (fixed only in zod 4.6.6).
  Local REST API 5.6.0 wraps an extension's tool fields in its own zod 3 `z.object` and converts
  them with `zod-to-json-schema`, which reads zod 3 only, and declares zod `^3.25.76` as a peer
  dependency; zod 4 schemas would reach MCP clients as empty schemas. The advisory names zod 4's
  `$ZodArray`, which the zod 3 API this plugin imports does not use. Move to zod 4 once the host
  accepts zod 4 schemas.
