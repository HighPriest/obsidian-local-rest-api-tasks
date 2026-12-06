import type { OpenApiObject } from "obsidian-local-rest-api";

import { MAX_BATCH_OPERATIONS } from "../batchInput";
import { DATE_EXPRESSION_FORMS } from "../inputValidation";
import { TASK_DATE_FIELDS, TASK_PRIORITIES, type TaskDateField } from "../taskDto";

type Components = Record<string, Record<string, OpenApiObject>>;

export function schemaRef(name: string): OpenApiObject {
	return { $ref: `#/components/schemas/${name}` };
}

const DATE_FORMAT = { type: "string", format: "date", pattern: "^\\d{4}-\\d{2}-\\d{2}$" };
const NULLABLE_DATE = { ...DATE_FORMAT, type: ["string", "null"] };
const TASKS_ID = { type: "string", pattern: "^[A-Za-z0-9_-]+$" };

function objectOf(
	properties: Record<string, OpenApiObject>,
	required = Object.keys(properties),
): OpenApiObject {
	return { type: "object", properties, required };
}

function nullable(schema: OpenApiObject): OpenApiObject {
	return { anyOf: [schema, { type: "null" }] };
}

const ignoredGlobalQuery: OpenApiObject = {
	type: "array",
	items: { type: "string" },
	description: "Lines of the Tasks global query this extension could not apply.",
};

const DATE_DESCRIPTIONS: Record<TaskDateField, string> = {
	due: "📅 due date.",
	scheduled: "⏳ scheduled date.",
	start: "🛫 start date.",
	created: "➕ created date.",
	done: "✅ done date.",
	cancelled: "❌ cancelled date.",
};

function datePropertiesOf(schema: OpenApiObject): Record<string, OpenApiObject> {
	return Object.fromEntries(
		TASK_DATE_FIELDS.map((field) => [
			field,
			{ ...schema, description: DATE_DESCRIPTIONS[field] },
		]),
	);
}

const taskDates = objectOf(datePropertiesOf(NULLABLE_DATE));

const taskProperties: Record<string, OpenApiObject> = {
	id: { type: "string", description: "The task id other task routes take." },
	path: { type: "string", description: "Vault path of the note." },
	line: { type: "integer", minimum: 1, description: "1-based line number in the note." },
	status: schemaRef("TaskStatus"),
	description: {
		type: "string",
		description: "The task text without its fields, tags and the global filter included.",
	},
	tags: { type: "array", items: { type: "string" }, description: "Tags, each with its #." },
	priority: { type: "string", enum: TASK_PRIORITIES },
	urgency: {
		type: ["number", "null"],
		description: "Tasks' urgency score; null when the installed Tasks has none.",
	},
	dates: schemaRef("TaskDates"),
	recurrence: { type: ["string", "null"], description: '🔁 rule, e.g. "every week".' },
	onCompletion: { type: ["string", "null"], description: "🏁 action: keep or delete." },
	taskId: { type: ["string", "null"], description: "The task's 🆔 value." },
	dependsOn: {
		type: "array",
		items: { type: "string" },
		description: "⛔ 🆔 values of the tasks this one waits for.",
	},
	blockLink: { type: ["string", "null"], description: 'Block link, e.g. "^abc".' },
	heading: { type: ["string", "null"], description: "The nearest heading above the task." },
	raw: { type: "string", description: "The task line as written in the note." },
};

const task = objectOf(taskProperties);

const listedTask: OpenApiObject = {
	...objectOf(taskProperties, ["id"]),
	description: "A task with every field, or with `id` and the fields `fields` names.",
};

const writableFields: Record<string, OpenApiObject> = {
	description: {
		type: "string",
		minLength: 1,
		description: "The task text on one line, tags included.",
	},
	status: {
		type: "string",
		minLength: 1,
		maxLength: 1,
		description: 'Status symbol, e.g. " " or "x"; `GET /tasks/statuses/` lists them.',
	},
	priority: { type: "string", enum: TASK_PRIORITIES, description: '"none" removes it.' },
	recurrence: {
		type: ["string", "null"],
		minLength: 1,
		description: '🔁 rule, e.g. "every week"; null removes it.',
	},
	onCompletion: {
		type: ["string", "null"],
		enum: ["keep", "delete", null],
		description: "🏁 keep or delete the line once done; null removes the rule.",
	},
	taskId: { ...TASKS_ID, type: ["string", "null"], description: "🆔 value; null removes it." },
	dependsOn: {
		type: "array",
		items: TASKS_ID,
		description: "⛔ 🆔 values of the tasks this one waits for.",
	},
	dates: {
		type: "object",
		additionalProperties: false,
		properties: datePropertiesOf({ type: ["string", "null"] }),
		description:
			`Dates to set, each as ${DATE_EXPRESSION_FORMS}; null removes a date, and an ` +
			"absent date stays as it is.",
	},
};

const NOTE_TARGET_DESCRIPTION = "Give the note as `path` or `dailyNote`, not both.";

const noteTargetProperties: Record<string, OpenApiObject> = {
	path: { type: "string", minLength: 1, description: 'Vault path, e.g. "Projects/Home.md".' },
	dailyNote: {
		type: "string",
		description:
			"Date of an existing daily note, from the Daily Notes core plugin, as " +
			`${DATE_EXPRESSION_FORMS}.`,
	},
	heading: {
		type: "string",
		minLength: 1,
		description:
			"Heading to write under. Defaults to the heading set in the extension's " +
			'settings ("Tasks") for a daily note, else the task goes at the end of the note.',
	},
};

const taskCreateProperties: Record<string, OpenApiObject> = {
	...noteTargetProperties,
	tags: {
		type: "array",
		items: { type: "string", pattern: "^#?[^\\s#]+$" },
		description: "Tags to append to the description, with or without #.",
	},
	...writableFields,
};

const taskCreateInput: OpenApiObject = {
	type: "object",
	additionalProperties: false,
	required: ["description"],
	description: NOTE_TARGET_DESCRIPTION,
	properties: taskCreateProperties,
};

const taskUpdateInput: OpenApiObject = {
	type: "object",
	additionalProperties: false,
	minProperties: 1,
	description: "The fields to change; every other field stays as it is.",
	properties: writableFields,
};

const taskIdProperty = { id: { type: "string", description: "A task id, or a Tasks 🆔 value." } };

function batchOperation(
	op: string,
	properties: Record<string, OpenApiObject>,
	required: string[],
): OpenApiObject {
	return {
		type: "object",
		additionalProperties: false,
		required: ["op", ...required],
		properties: { op: { const: op }, ...properties },
	};
}

const taskBatchInput: OpenApiObject = {
	type: "object",
	additionalProperties: false,
	required: ["operations"],
	properties: {
		operations: {
			type: "array",
			minItems: 1,
			maxItems: MAX_BATCH_OPERATIONS,
			description: "Run in order. Each takes the arguments of its single route.",
			items: {
				oneOf: [
					batchOperation("create", taskCreateProperties, ["description"]),
					batchOperation("update", { ...taskIdProperty, ...writableFields }, ["id"]),
					batchOperation("toggle", taskIdProperty, ["id"]),
					batchOperation("move", { ...taskIdProperty, ...noteTargetProperties }, ["id"]),
					batchOperation(
						"delete",
						{
							...taskIdProperty,
							cascade: {
								type: "boolean",
								default: false,
								description: "Also delete the lines nested under the task.",
							},
						},
						["id"],
					),
				],
			},
		},
		stopOnError: {
			type: "boolean",
			default: true,
			description: "Skip the operations after the first that fails.",
		},
	},
};

const writtenLine = objectOf({
	id: { type: "string", description: "The id of the line as written." },
	line: { type: "integer", minimum: 1 },
	raw: { type: "string" },
});

const schemas: Record<string, OpenApiObject> = {
	TaskStatus: objectOf({
		symbol: { type: "string", description: 'The character between the brackets, e.g. "x".' },
		name: { type: "string" },
		type: {
			type: "string",
			description: "TODO, IN_PROGRESS, DONE, CANCELLED, NON_TASK or EMPTY.",
		},
	}),
	TaskDates: taskDates,
	Task: task,
	ListedTask: listedTask,
	TaskDetail: {
		allOf: [
			schemaRef("Task"),
			objectOf({
				parentTask: nullable(schemaRef("Task")),
				childTasks: { type: "array", items: schemaRef("Task") },
				blockedBy: {
					type: "array",
					items: schemaRef("Task"),
					description: "The tasks this one waits on (its ⛔ ids), done or not.",
				},
				blocking: {
					type: "array",
					items: schemaRef("Task"),
					description: "The tasks that wait on this one's 🆔.",
				},
				missingDependencies: {
					type: "array",
					items: { type: "string" },
					description: "⛔ ids no task in the vault has.",
				},
				truncated: {
					type: "boolean",
					description:
						"Always false here; MCP's task_get may cut the related-task lists.",
				},
			}),
		],
	},
	TaskList: objectOf({
		total: { type: "integer", description: "Tasks matching the filters, before paging." },
		offset: { type: "integer" },
		limit: { type: "integer" },
		nextOffset: {
			type: ["integer", "null"],
			description: "The offset of the next page; null on the last page.",
		},
		truncated: {
			type: "boolean",
			description: "Always false here; MCP's task_list may cut a page to fit one result.",
		},
		tasks: { type: "array", items: schemaRef("ListedTask") },
		ignoredGlobalQuery,
	}),
	TaskSummary: objectOf({
		total: { type: "integer", description: "Tasks matching the filters." },
		open: { type: "integer", description: "Of those, the tasks not done or cancelled." },
		overdue: { type: "integer", description: "Open tasks due before today." },
		dueToday: { type: "integer", description: "Open tasks due today." },
		groups: {
			type: "array",
			description: "By count, largest first, then by key; empty without `groupBy`.",
			items: objectOf(
				{
					key: { type: ["string", "null"] },
					type: { type: "string", description: "The status type, in status groups." },
					symbol: { type: "string", description: "The status symbol, in status groups." },
					count: { type: "integer" },
				},
				["key", "count"],
			),
		},
		truncated: {
			type: "boolean",
			description: "Always false here; MCP's task_summary may drop the smallest groups.",
		},
		ignoredGlobalQuery,
	}),
	NoteTasks: objectOf({
		path: { type: "string" },
		tasks: { type: "array", items: schemaRef("ListedTask"), description: "In line order." },
	}),
	TaskStatusList: objectOf({
		statuses: {
			type: "array",
			items: objectOf({
				symbol: { type: "string" },
				name: { type: "string" },
				type: { type: "string" },
				nextSymbol: { type: "string", description: "The status a toggle moves to." },
			}),
		},
	}),
	TaskCreateInput: taskCreateInput,
	TaskUpdateInput: taskUpdateInput,
	TaskMoveInput: {
		type: "object",
		additionalProperties: false,
		description: NOTE_TARGET_DESCRIPTION,
		properties: noteTargetProperties,
	},
	TaskWriteResult: objectOf({
		written: {
			type: "array",
			items: writtenLine,
			description: "The lines written: none, one, or two for a recurring task done.",
		},
		tasks: {
			type: "array",
			items: schemaRef("Task"),
			description:
				"The written lines as Tasks indexed them, when it did so within 2 seconds.",
		},
	}),
	TaskDeleteResult: objectOf({
		deleted: {
			type: "array",
			items: objectOf({ line: { type: "integer", minimum: 1 }, raw: { type: "string" } }),
		},
	}),
	TaskBatchInput: taskBatchInput,
	TaskBatchResult: objectOf({
		results: {
			type: "array",
			description: "One per operation, in order.",
			items: objectOf(
				{
					index: { type: "integer", minimum: 0 },
					ok: { type: "boolean" },
					written: {
						type: "array",
						items: writtenLine,
						description:
							"Where the lines are after the whole batch; a line a later operation " +
							"rewrote keeps the id it was written with.",
					},
					tasks: { type: "array", items: schemaRef("Task") },
					deleted: {
						type: "array",
						items: objectOf({
							line: { type: "integer", minimum: 1 },
							raw: { type: "string" },
						}),
					},
					error: {
						...schemaRef("Error"),
						description:
							"Why the operation failed; `50030` for a failure outside this " +
							"extension's errors.",
					},
					skipped: { const: true, description: "Not run, after an earlier failure." },
				},
				["index"],
			),
		},
	}),
};

export const TASK_ID_PARAMETER = "TaskId";
export const TASKS_UNAVAILABLE_RESPONSE = "TasksUnavailable";

export const TASKS_COMPONENTS: Components = {
	schemas,
	parameters: {
		[TASK_ID_PARAMETER]: {
			name: "id",
			in: "path",
			required: true,
			description:
				"A task id from a task list (`<base64url path>:<line>:<hash>`, stale once the " +
				"line changes), or a Tasks 🆔 value.",
			schema: { type: "string" },
		},
	},
	responses: {
		[TASKS_UNAVAILABLE_RESPONSE]: {
			description:
				"`50330`: the Tasks plugin is not enabled. `50331`: it is still indexing the " +
				"vault; retry after `Retry-After` seconds.",
			headers: {
				"Retry-After": {
					description: "Seconds to wait before retrying, sent with `50331`.",
					schema: { type: "integer" },
				},
			},
			content: { "application/json": { schema: schemaRef("Error") } },
		},
	},
};
