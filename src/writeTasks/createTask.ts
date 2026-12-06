import type { ExtensionContext } from "../context";
import { ensureTasksReady, findStatus, getNoteFile } from "../resolveTask";
import { NEW_TASK_LAYOUT, serializeTaskLine } from "../serializer";
import { type CreateTaskInput, parseCreateTaskInput } from "../taskInput";
import { insertAtTarget, resolveNoteTarget } from "./noteTarget";
import {
	finishTaskWrite,
	type PendingTaskWrite,
	pendingWrite,
	processNote,
	type TaskWriteResult,
	writtenLinesAt,
} from "./noteWrite";

const TODO_SYMBOL = " ";

export async function createTask(
	context: ExtensionContext,
	body: unknown,
): Promise<TaskWriteResult> {
	return finishTaskWrite(context, await writeCreateTask(context, body));
}

export async function writeCreateTask(
	context: ExtensionContext,
	body: unknown,
): Promise<PendingTaskWrite> {
	const input = parseCreateTaskInput(body, context.today());
	ensureTasksReady(context.tasksSource);
	const status = await findStatus(context, input.status ?? TODO_SYMBOL);
	const { globalFilter, setCreatedDate } = await context.tasksSource.newTaskSettings();
	const target = resolveNoteTarget(context, input);
	const file = getNoteFile(context, target.path);

	const line = serializeTaskLine(
		{
			status: status.symbol,
			description: withGlobalFilter(withTags(input.description, input.tags), globalFilter),
			priority: input.priority ?? "none",
			recurrence: input.recurrence ?? null,
			onCompletion: input.onCompletion ?? null,
			taskId: input.taskId ?? null,
			dependsOn: input.dependsOn ?? [],
			dates: {
				due: input.dates?.due ?? null,
				scheduled: input.dates?.scheduled ?? null,
				start: input.dates?.start ?? null,
				created: createdDateOf(input, setCreatedDate, context.today()),
				done: input.dates?.done ?? null,
				cancelled: input.dates?.cancelled ?? null,
			},
			blockLink: null,
		},
		NEW_TASK_LAYOUT,
	);

	const written = await processNote(context, file, (fileText) => {
		const inserted = insertAtTarget(fileText, target, [line]);
		return {
			fileText: inserted.fileText,
			result: writtenLinesAt(target.path, inserted.result, [line]),
		};
	});
	return pendingWrite(target.path, written);
}

function createdDateOf(
	input: CreateTaskInput,
	setCreatedDate: boolean,
	today: string,
): string | null {
	if (input.dates?.created !== undefined) return input.dates.created;
	return setCreatedDate ? today : null;
}

/** Tasks only sees a line with its global filter as a task, and its editor prepends the filter. */
function withGlobalFilter(description: string, globalFilter: string): string {
	if (globalFilter === "" || description.includes(globalFilter)) return description;
	return `${globalFilter} ${description}`;
}

function withTags(description: string, tags: string[]): string {
	const words = new Set(description.toLowerCase().split(/\s+/));
	const missingTags = tags.filter((tag) => !words.has(tag.toLowerCase()));
	return [description, ...missingTags].join(" ");
}
