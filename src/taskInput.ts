import { z } from "zod";

import { booleanFlag, isoDate, parseOrThrow } from "./inputValidation";
import { TaskApiError } from "./taskApiError";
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
		due: isoDate.nullable(),
		scheduled: isoDate.nullable(),
		start: isoDate.nullable(),
		created: isoDate.nullable(),
		done: isoDate.nullable(),
		cancelled: isoDate.nullable(),
	})
	.partial()
	.strict();

const optionalTaskFields = z
	.object({
		description: singleLineText,
		status: statusSymbol,
		priority: z.enum(TASK_PRIORITIES),
		recurrence: singleLineText.nullable(),
		onCompletion: z.enum(["keep", "delete"]).nullable(),
		taskId: tasksId.nullable(),
		dependsOn: z.array(tasksId),
		dates: datesInput,
	})
	.partial();

export const createTaskInputSchema = optionalTaskFields
	.extend({
		path: z.string().min(1).optional(),
		dailyNote: isoDate.optional(),
		heading: singleLineText.optional(),
		description: singleLineText,
		tags: z.array(tag).default([]),
	})
	.strict();

export const updateTaskInputSchema = optionalTaskFields.strict();

const deleteTaskOptionsSchema = z.object({ cascade: booleanFlag.default("false") }).strict();

export type CreateTaskInput = z.output<typeof createTaskInputSchema>;
export type UpdateTaskInput = z.output<typeof updateTaskInputSchema>;
export type DeleteTaskOptions = z.output<typeof deleteTaskOptionsSchema>;

export function parseCreateTaskInput(body: unknown): CreateTaskInput {
	return parseOrThrow(createTaskInputSchema, body, "invalid_body");
}

export function parseUpdateTaskInput(body: unknown): UpdateTaskInput {
	const changes = parseOrThrow(updateTaskInputSchema, body, "invalid_body");
	if (Object.keys(changes).length === 0) {
		throw new TaskApiError(400, "invalid_body", "Give at least one field to change.");
	}
	return changes;
}

export function parseDeleteTaskOptions(query: unknown): DeleteTaskOptions {
	return parseOrThrow(deleteTaskOptionsSchema, query, "invalid_query");
}
