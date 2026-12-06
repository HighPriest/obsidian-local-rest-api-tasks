import type { OpenApiObject } from "obsidian-local-rest-api";

import {
	BATCH_PATH,
	NOTE_TASKS_SUBRESOURCE,
	STATUSES_PATH,
	SUMMARY_PATH,
	TASK_PATH,
	TASKS_PATH,
	MOVE_TASK_PATH,
	TOGGLE_TASK_PATH,
} from "../routes";
import { TASK_DATE_FIELDS, TASK_FIELDS, TASK_PRIORITIES } from "../taskDto";
import { DATE_EXPRESSION_FORMS } from "../inputValidation";
import { DATE_RANGE_PARAMS, GROUP_BY_FIELDS, SORT_FIELDS } from "../taskQuery";
import { schemaRef, TASK_ID_PARAMETER, TASKS_UNAVAILABLE_RESPONSE } from "./components";

export const TASKS_TAG = "Tasks";

const taskIdParameter = { $ref: `#/components/parameters/${TASK_ID_PARAMETER}` };
const tasksUnavailable = { $ref: `#/components/responses/${TASKS_UNAVAILABLE_RESPONSE}` };

function toOpenApiPath(expressPath: string): string {
	return expressPath.replace(/:(\w+)/g, "{$1}");
}

function jsonContent(schemaName: string): OpenApiObject {
	return { "application/json": { schema: schemaRef(schemaName) } };
}

function success(description: string, schemaName: string): OpenApiObject {
	return { description, content: jsonContent(schemaName) };
}

function failure(description: string): OpenApiObject {
	return { description, content: jsonContent("Error") };
}

function queryParameter(name: string, description: string, schema: OpenApiObject): OpenApiObject {
	return { name, in: "query", required: false, description, schema };
}

function commaListParameter(name: string, description: string, items?: unknown[]): OpenApiObject {
	const itemNote = items ? ` One or more of: ${items.join(", ")}.` : "";
	return queryParameter(name, `${description} Comma-separated.${itemNote}`, { type: "string" });
}

function repeatableParameter(name: string, description: string): OpenApiObject {
	return {
		...queryParameter(name, `${description} Repeat the parameter for several.`, {
			type: "array",
			items: { type: "string", minLength: 1 },
		}),
		style: "form",
		explode: true,
	};
}

const BOOLEAN_FLAG = { type: "string", enum: ["true", "false"] };

const fieldsParameter = commaListParameter(
	"fields",
	"Task fields to return; `id` is always returned. Without it, every field is.",
	[...TASK_FIELDS],
);

const filterParameters: OpenApiObject[] = [
	commaListParameter(
		"status",
		"Status types (todo, in_progress, done, cancelled), names or symbols; any matches.",
	),
	commaListParameter("excludeStatus", "Statuses to leave out, given as `status` is."),
	queryParameter(
		"open",
		"`true`: only tasks not done or cancelled. `false`: only done or cancelled tasks.",
		BOOLEAN_FLAG,
	),
	repeatableParameter("path", 'Vault path prefix, e.g. "Work/"; any matches.'),
	repeatableParameter("excludePath", "Vault path prefix to leave out."),
	commaListParameter("tag", "Tags, with or without #; any matches."),
	commaListParameter("excludeTag", "Tags to leave out, with the tags nested under them."),
	repeatableParameter(
		"heading",
		"Heading the task sits under, matched exactly but ignoring case; any matches.",
	),
	queryParameter(
		"recurring",
		"`true`: only recurring tasks. `false`: only tasks without a recurrence.",
		BOOLEAN_FLAG,
	),
	queryParameter(
		"blocked",
		"`true`: only open tasks waiting on an open task (⛔), as Tasks' `is blocked`. " +
			"`false`: every other task.",
		BOOLEAN_FLAG,
	),
	queryParameter(
		"blocking",
		"`true`: only open tasks an open task waits on, as Tasks' `is blocking`. " +
			"`false`: every other task.",
		BOOLEAN_FLAG,
	),
	queryParameter("text", "Case-insensitive text in the description.", { type: "string" }),
	commaListParameter("priority", "Priorities; any matches.", [...TASK_PRIORITIES]),
	...DATE_RANGE_PARAMS.map(({ name, description }) =>
		queryParameter(name, `${description} As ${DATE_EXPRESSION_FORMS}.`, { type: "string" }),
	),
	queryParameter("overdue", "`true`: only open tasks due before today.", BOOLEAN_FLAG),
	commaListParameter("hasDate", "Dates every task must have.", [...TASK_DATE_FIELDS]),
	commaListParameter("noDate", "Dates no task may have.", [...TASK_DATE_FIELDS]),
	queryParameter("respectGlobalQuery", "Apply the path exclusions of the Tasks global query.", {
		...BOOLEAN_FLAG,
		default: "true",
	}),
];

const listParameters: OpenApiObject[] = [
	...filterParameters,
	commaListParameter("sort", `Sort keys; prefix "-" for descending.`, [...SORT_FIELDS]),
	fieldsParameter,
	queryParameter("limit", "Page size. Follow `nextOffset` for the next page.", {
		type: "integer",
		minimum: 1,
		maximum: 1000,
		default: 100,
	}),
	queryParameter("offset", "Tasks to skip.", { type: "integer", minimum: 0, default: 0 }),
];

const invalidQuery = failure("`40030`: a query parameter is unknown or invalid.");

const invalidTaskId = failure("`40031`: the id is neither a task id nor a Tasks 🆔 value.");
const taskNotFound = failure("`40430`: the note does not exist. `40431`: no such task.");

function staleOr(extra = ""): OpenApiObject {
	return failure(
		"`40930`: the task's line changed since its id was issued; list the tasks again. " +
			`\`40931\`: several tasks share this 🆔 value.${extra}`,
	);
}

const noteTasksOperation: OpenApiObject = {
	tags: [TASKS_TAG],
	summary: "List the tasks in one note.",
	parameters: [fieldsParameter],
	responses: {
		"200": success("The note's tasks, in line order.", "NoteTasks"),
		"503": tasksUnavailable,
	},
};

export const TASKS_PATHS: Record<string, OpenApiObject> = {
	[TASKS_PATH]: {
		get: {
			tags: [TASKS_TAG],
			summary: "List tasks, filtered, sorted and paged.",
			description:
				"All filters combine with AND. Without `sort`, tasks come in the order " +
				"the Tasks plugin keeps them.",
			parameters: listParameters,
			responses: {
				"200": success("The matching tasks.", "TaskList"),
				"400": invalidQuery,
				"503": tasksUnavailable,
			},
		},
		post: {
			tags: [TASKS_TAG],
			summary: "Create a task.",
			description:
				"Writes one task line in the Tasks emoji format. The Tasks global filter is " +
				"prepended when the description lacks it, and today's ➕ date is added when " +
				"Tasks is set to add created dates.",
			requestBody: { required: true, content: jsonContent("TaskCreateInput") },
			responses: {
				"201": success("The line written.", "TaskWriteResult"),
				"400": failure(
					"`40032`: the body is invalid. `40033`: unknown status symbol. " +
						"`40034`: the note has no such heading.",
				),
				"404": failure("`40430`: the note or daily note does not exist."),
				"503": tasksUnavailable,
			},
		},
	},
	[STATUSES_PATH]: {
		get: {
			tags: [TASKS_TAG],
			summary: "List the statuses configured in the Tasks plugin.",
			responses: {
				"200": success("Core statuses first, then custom ones.", "TaskStatusList"),
				"503": tasksUnavailable,
			},
		},
	},
	[SUMMARY_PATH]: {
		get: {
			tags: [TASKS_TAG],
			summary: "Count the tasks matching the list filters, optionally grouped.",
			parameters: [
				...filterParameters,
				queryParameter(
					"groupBy",
					"Count the tasks per value of this field, largest group first. A task with " +
						"several tags counts under each; tasks without a tag or heading count " +
						"under `null`.",
					{ type: "string", enum: [...GROUP_BY_FIELDS] },
				),
			],
			responses: {
				"200": success("The counts.", "TaskSummary"),
				"400": invalidQuery,
				"503": tasksUnavailable,
			},
		},
	},
	[BATCH_PATH]: {
		post: {
			tags: [TASKS_TAG],
			summary: "Run create, update, toggle, move and delete operations in order.",
			description:
				"Not a transaction: each operation writes as its single route does. An " +
				"operation can name a task by an id from before the batch even after an " +
				"earlier operation shifted its line, but not a line an earlier operation " +
				"rewrote. The Tasks cache is waited for once, at the end.",
			requestBody: { required: true, content: jsonContent("TaskBatchInput") },
			responses: {
				"200": success("One result per operation.", "TaskBatchResult"),
				"400": failure(
					"`40031` or `40032`: an operation, named in the message as " +
						"`operations[i]`, is invalid; nothing ran.",
				),
				"503": tasksUnavailable,
			},
		},
	},
	[toOpenApiPath(TASK_PATH)]: {
		parameters: [taskIdParameter],
		get: {
			tags: [TASKS_TAG],
			summary: "Get one task, with its parent and child tasks.",
			responses: {
				"200": success("The task.", "TaskDetail"),
				"400": invalidTaskId,
				"404": taskNotFound,
				"409": staleOr(),
				"503": tasksUnavailable,
			},
		},
		patch: {
			tags: [TASKS_TAG],
			summary: "Change a task's fields.",
			description:
				"Rewrites the line in the Tasks emoji format, keeping its indentation and " +
				"list marker. A status change to done goes through the Tasks toggle, so " +
				"recurrence and ✅ dates work as in the editor.",
			requestBody: { required: true, content: jsonContent("TaskUpdateInput") },
			responses: {
				"200": success("The lines written.", "TaskWriteResult"),
				"400": failure(
					"`40031`: invalid id. `40032`: the body is invalid. " +
						"`40033`: unknown status symbol.",
				),
				"404": taskNotFound,
				"409": staleOr(
					" `40932`: toggling cannot reach the requested status from the current one.",
				),
				"503": tasksUnavailable,
			},
		},
		delete: {
			tags: [TASKS_TAG],
			summary: "Delete a task's line.",
			parameters: [
				queryParameter("cascade", "`true`: also delete the lines nested under the task.", {
					...BOOLEAN_FLAG,
					default: "false",
				}),
			],
			responses: {
				"200": success("The lines deleted.", "TaskDeleteResult"),
				"400": failure("`40030`: invalid `cascade`. `40031`: invalid id."),
				"404": taskNotFound,
				"409": staleOr(" `40933`: lines are nested under the task; pass `cascade=true`."),
				"503": tasksUnavailable,
			},
		},
	},
	[toOpenApiPath(TOGGLE_TASK_PATH)]: {
		parameters: [taskIdParameter],
		post: {
			tags: [TASKS_TAG],
			summary: "Toggle a task, as clicking its checkbox does.",
			description:
				"Uses the Tasks plugin's own toggle, so a recurring task done also writes its " +
				"next occurrence, and an `onCompletion: delete` task removes its line.",
			responses: {
				"200": success("The lines written.", "TaskWriteResult"),
				"400": invalidTaskId,
				"404": taskNotFound,
				"409": staleOr(),
				"503": tasksUnavailable,
			},
		},
	},
	[toOpenApiPath(MOVE_TASK_PATH)]: {
		parameters: [taskIdParameter],
		post: {
			tags: [TASKS_TAG],
			summary: "Move a task, with its nested lines, to another note or heading.",
			description:
				"The lines are re-indented so the task is top-level at the target, and are " +
				"otherwise kept byte for byte. Across notes the copy is written first and the " +
				"original removed second; if the original changed in between, the copy is " +
				"taken back out.",
			requestBody: { required: true, content: jsonContent("TaskMoveInput") },
			responses: {
				"200": success("The lines written at the target.", "TaskWriteResult"),
				"400": failure(
					"`40031`: invalid id. `40032`: the body is invalid. " +
						"`40034`: the note has no such heading.",
				),
				"404": failure(
					"`40430`: the note, daily note or target note does not exist. " +
						"`40431`: no such task.",
				),
				"409": staleOr(
					" `40934`: the task changed mid-move and its copy changed too, so both " +
						"copies stay in the vault; the message says where.",
				),
				"503": tasksUnavailable,
			},
		},
	},
	[`/vault/{filename}/${NOTE_TASKS_SUBRESOURCE}/`]: {
		parameters: [
			{
				name: "filename",
				in: "path",
				required: true,
				description: "Vault path of the note.",
				schema: { type: "string", format: "path" },
			},
		],
		get: noteTasksOperation,
	},
	[`/active/${NOTE_TASKS_SUBRESOURCE}/`]: {
		get: { ...noteTasksOperation, summary: "List the tasks in the active note." },
	},
};
