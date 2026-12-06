import type { ExtensionContext } from "../context";
import { dailyNotePath } from "../dailyNotes";
import { findInsertionIndex } from "../noteStructure";
import { ensureTasksReady, findStatus, getNoteFile } from "../resolveTask";
import { NEW_TASK_LAYOUT, serializeTaskLine } from "../serializer";
import { TaskApiError } from "../taskApiError";
import { type CreateTaskInput, parseCreateTaskInput } from "../taskInput";
import { insertLines, readLines } from "../writer";
import { finishTaskWrite, processNote, type TaskWriteResult, writtenLinesAt } from "./noteWrite";

const DAILY_NOTE_HEADING = "Tasks";
const TODO_SYMBOL = " ";

export async function createTask(
	context: ExtensionContext,
	body: unknown,
): Promise<TaskWriteResult> {
	const input = parseCreateTaskInput(body);
	ensureTasksReady(context.tasksSource);
	const status = await findStatus(context, input.status ?? TODO_SYMBOL);
	const path = targetPath(context, input);
	const heading =
		input.heading ?? (input.dailyNote === undefined ? undefined : DAILY_NOTE_HEADING);
	const file = getNoteFile(context, path);

	const line = serializeTaskLine(
		{
			status: status.symbol,
			description: withTags(input.description, input.tags),
			priority: input.priority ?? "none",
			recurrence: input.recurrence ?? null,
			onCompletion: input.onCompletion ?? null,
			taskId: input.taskId ?? null,
			dependsOn: input.dependsOn ?? [],
			dates: {
				due: input.dates?.due ?? null,
				scheduled: input.dates?.scheduled ?? null,
				start: input.dates?.start ?? null,
				created: input.dates?.created ?? null,
				done: input.dates?.done ?? null,
				cancelled: input.dates?.cancelled ?? null,
			},
			blockLink: null,
		},
		NEW_TASK_LAYOUT,
	);

	const written = await processNote(context, file, (fileText) => {
		const index = findInsertionIndex(readLines(fileText), heading);
		if (index === null) {
			throw new TaskApiError(
				400,
				"heading_not_found",
				`The note "${path}" has no heading "${heading}".`,
			);
		}
		return {
			fileText: insertLines(fileText, index, [line]),
			result: writtenLinesAt(path, index, [line]),
		};
	});
	return finishTaskWrite(context, path, written);
}

function targetPath(context: ExtensionContext, input: CreateTaskInput): string {
	if (input.path !== undefined && input.dailyNote !== undefined) {
		throw new TaskApiError(400, "invalid_body", "Give either path or dailyNote, not both.");
	}
	if (input.dailyNote !== undefined) return dailyNotePath(context.app, input.dailyNote);
	if (input.path !== undefined) return input.path;
	throw new TaskApiError(400, "invalid_body", "Give the note as path or dailyNote.");
}

function withTags(description: string, tags: string[]): string {
	const words = new Set(description.toLowerCase().split(/\s+/));
	const missingTags = tags.filter((tag) => !words.has(tag.toLowerCase()));
	return [description, ...missingTags].join(" ");
}
