import { z } from "zod";

import {
	booleanFlag,
	DATE_EXPRESSION_FORMS,
	dateExpression,
	parseOrThrow,
} from "./inputValidation";
import { resolveDate } from "./relativeDate";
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
		due: dateExpression.nullable().describe("📅 due date"),
		scheduled: dateExpression.nullable().describe("⏳ scheduled date"),
		start: dateExpression.nullable().describe("🛫 start date"),
		created: dateExpression.nullable().describe("➕ created date"),
		done: dateExpression.nullable().describe("✅ done date"),
		cancelled: dateExpression.nullable().describe("❌ cancelled date"),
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
		dates: datesInput.describe(`Dates as ${DATE_EXPRESSION_FORMS}; null removes a date.`),
	})
	.partial();

const noteTargetFields = {
	path: z
		.string()
		.min(1)
		.optional()
		.describe('Vault path of the note, e.g. "Projects/Home.md"; give this or dailyNote.'),
	dailyNote: dateExpression
		.optional()
		.describe(
			`Date of the daily note to write to, as ${DATE_EXPRESSION_FORMS}; give this or path.`,
		),
	heading: singleLineText
		.optional()
		.describe('Heading to write under; default "Tasks" in daily notes, else the note end.'),
};

export const createTaskInputSchema = optionalTaskFields
	.extend({
		...noteTargetFields,
		description: singleLineText.describe(DESCRIPTION_TEXT),
		tags: z
			.array(tag)
			.default([])
			.describe("Tags to add to the description, with or without #."),
	})
	.strict();

export const updateTaskInputSchema = optionalTaskFields.strict();

export const moveTaskInputSchema = z.object(noteTargetFields).strict();

const deleteTaskOptionsSchema = z.object({ cascade: booleanFlag.default("false") }).strict();

type DatesInput = z.output<typeof datesInput>;
export type CreateTaskInput = z.output<typeof createTaskInputSchema>;
export type UpdateTaskInput = z.output<typeof updateTaskInputSchema>;
export type MoveTaskInput = z.output<typeof moveTaskInputSchema>;
export type DeleteTaskOptions = z.output<typeof deleteTaskOptionsSchema>;
export type NoteTargetInput = Pick<CreateTaskInput, "path" | "dailyNote" | "heading">;

export function parseCreateTaskInput(body: unknown, today: string): CreateTaskInput {
	const input = parseOrThrow(createTaskInputSchema, body, TaskErrorCode.InvalidBody);
	ensureOneNote(input);
	return withResolvedDailyNote(withResolvedDates(input, today), today);
}

export function parseMoveTaskInput(body: unknown, today: string): MoveTaskInput {
	const input = parseOrThrow(moveTaskInputSchema, body, TaskErrorCode.InvalidBody);
	ensureOneNote(input);
	return withResolvedDailyNote(input, today);
}

export function parseUpdateTaskInput(body: unknown, today: string): UpdateTaskInput {
	const changes = parseOrThrow(updateTaskInputSchema, body, TaskErrorCode.InvalidBody);
	if (Object.keys(changes).length === 0) {
		throw new TaskApiError(TaskErrorCode.InvalidBody, "Give at least one field to change.");
	}
	return withResolvedDates(changes, today);
}

function ensureOneNote(input: NoteTargetInput): void {
	if (input.path !== undefined && input.dailyNote !== undefined) {
		throw new TaskApiError(
			TaskErrorCode.InvalidBody,
			"Give either path or dailyNote, not both.",
		);
	}
	if (input.path === undefined && input.dailyNote === undefined) {
		throw new TaskApiError(TaskErrorCode.InvalidBody, "Give the note as path or dailyNote.");
	}
}

function withResolvedDailyNote<Input extends NoteTargetInput>(input: Input, today: string): Input {
	if (input.dailyNote === undefined) return input;
	return { ...input, dailyNote: resolveDate(input.dailyNote, today) };
}

function withResolvedDates<Input extends { dates?: DatesInput }>(
	input: Input,
	today: string,
): Input {
	if (input.dates === undefined) return input;
	const resolved = Object.fromEntries(
		Object.entries(input.dates).map(([field, date]) => [
			field,
			date === null ? null : resolveDate(date, today),
		]),
	);
	return { ...input, dates: resolved };
}

export function parseDeleteTaskOptions(query: unknown): DeleteTaskOptions {
	return parseOrThrow(deleteTaskOptionsSchema, query, TaskErrorCode.InvalidQuery);
}
