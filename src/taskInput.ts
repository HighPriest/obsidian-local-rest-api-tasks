import { z } from "zod";

import { booleanFlag, isoDate, parseOrThrow } from "./inputValidation";
import { TaskApiError, TaskErrorCode } from "./taskApiError";
import { TASK_PRIORITIES } from "./taskDto";

const singleLineText = z
	.string()
	.regex(/^[^\r\n]*$/, "must be a single line")
	.trim()
	.pipe(z.string().min(1, "must not be empty"));

const tasksId = z.string().regex(/^[A-Za-z0-9_-]+$/, "may hold only letters, digits, - and _");

const statusSymbol = z
	.string()
	.refine((symbol) => [...symbol].length === 1, "must be one character");

const tag = z
	.string()
	.regex(/^#?[^\s#]+$/, "must be one tag without spaces")
	.transform((name) => (name.startsWith("#") ? name : `#${name}`));

const datesInput = z
	.object({
		due: isoDate.nullable().describe("📅 due date"),
		scheduled: isoDate.nullable().describe("⏳ scheduled date"),
		start: isoDate.nullable().describe("🛫 start date"),
		created: isoDate.nullable().describe("➕ created date"),
		done: isoDate.nullable().describe("✅ done date"),
		cancelled: isoDate.nullable().describe("❌ cancelled date"),
	})
	.partial()
	.strict();

const DESCRIPTION_TEXT = "The task text on one line, tags included.";

const optionalTaskFields = z
	.object({
		description: singleLineText.describe(DESCRIPTION_TEXT),
		status: statusSymbol.describe(
			'Status symbol, e.g. " " for todo or "x" for done; task_status_list lists them.',
		),
		priority: z.enum(TASK_PRIORITIES).describe('Priority; "none" removes it.'),
		recurrence: singleLineText
			.nullable()
			.describe('Recurrence rule, e.g. "every week"; null removes it.'),
		onCompletion: z
			.enum(["keep", "delete"])
			.nullable()
			.describe("Keep or delete the line once the task is done; null removes the rule."),
		taskId: tasksId.nullable().describe("The task's 🆔 value; null removes it."),
		dependsOn: z.array(tasksId).describe("🆔 values of the tasks this one waits for (⛔)."),
		dates: datesInput.describe("Dates as YYYY-MM-DD; null removes a date."),
	})
	.partial();

export const createTaskInputSchema = optionalTaskFields
	.extend({
		path: z
			.string()
			.min(1)
			.optional()
			.describe('Vault path of the note, e.g. "Projects/Home.md"; give this or dailyNote.'),
		dailyNote: isoDate
			.optional()
			.describe("Date of the daily note to write to, as YYYY-MM-DD; give this or path."),
		heading: singleLineText
			.optional()
			.describe('Heading to write under; default "Tasks" in daily notes, else the note end.'),
		description: singleLineText.describe(DESCRIPTION_TEXT),
		tags: z
			.array(tag)
			.default([])
			.describe("Tags to add to the description, with or without #."),
	})
	.strict();

export const updateTaskInputSchema = optionalTaskFields.strict();

const deleteTaskOptionsSchema = z.object({ cascade: booleanFlag.default("false") }).strict();

export type CreateTaskInput = z.output<typeof createTaskInputSchema>;
export type UpdateTaskInput = z.output<typeof updateTaskInputSchema>;
export type DeleteTaskOptions = z.output<typeof deleteTaskOptionsSchema>;

export function parseCreateTaskInput(body: unknown): CreateTaskInput {
	return parseOrThrow(createTaskInputSchema, body, TaskErrorCode.InvalidBody);
}

export function parseUpdateTaskInput(body: unknown): UpdateTaskInput {
	const changes = parseOrThrow(updateTaskInputSchema, body, TaskErrorCode.InvalidBody);
	if (Object.keys(changes).length === 0) {
		throw new TaskApiError(TaskErrorCode.InvalidBody, "Give at least one field to change.");
	}
	return changes;
}

export function parseDeleteTaskOptions(query: unknown): DeleteTaskOptions {
	return parseOrThrow(deleteTaskOptionsSchema, query, TaskErrorCode.InvalidQuery);
}
