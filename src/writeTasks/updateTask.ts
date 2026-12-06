import type { ExtensionContext } from "../context";
import {
	ensureTasksReady,
	findStatus,
	getNoteFile,
	locationOf,
	parseTaskKeyOrThrow,
	resolveTask,
} from "../resolveTask";
import {
	NEW_TASK_LAYOUT,
	readStatusSymbol,
	readTaskLineLayout,
	serializeTaskLine,
	type TaskLineFields,
	taskLineFieldsOf,
} from "../serializer";
import { TaskApiError, TaskErrorCode } from "../taskApiError";
import { toTaskDto } from "../taskDto";
import { parseUpdateTaskInput, type UpdateTaskInput } from "../taskInput";
import type { ConfiguredStatus } from "../tasksSource";
import { locateTaskLine, readLine, replaceLines } from "../writer";
import {
	finishTaskWrite,
	type PendingTaskWrite,
	pendingWrite,
	processNote,
	type TaskWriteResult,
	toggleLine,
	writtenLinesAt,
} from "./noteWrite";

const DONE_TYPE = "DONE";

type StatusChange = "completes" | "reopens" | "plain";

/** Completing a task goes through Tasks' toggle, so done dates and recurrence match the editor. */
export async function updateTask(
	context: ExtensionContext,
	key: string,
	body: unknown,
): Promise<TaskWriteResult> {
	return finishTaskWrite(context, await writeUpdateTask(context, key, body));
}

export async function writeUpdateTask(
	context: ExtensionContext,
	key: string,
	body: unknown,
): Promise<PendingTaskWrite> {
	const taskKey = parseTaskKeyOrThrow(key);
	const changes = parseUpdateTaskInput(body, context.today());
	ensureTasksReady(context.tasksSource);
	const task = resolveTask(context, taskKey);
	const current = toTaskDto(task);
	const targetStatus =
		changes.status === undefined ? undefined : await findStatus(context, changes.status);
	const statusChange = classifyStatusChange(current.status.type, targetStatus);
	const fields = applyChanges(taskLineFieldsOf(current), changes, statusChange);
	const location = locationOf(task);
	const file = getNoteFile(context, location.path);

	const written = await processNote(context, file, (fileText) => {
		const index = locateTaskLine(fileText, location);
		const layout = readTaskLineLayout(readLine(fileText, index)) ?? NEW_TASK_LAYOUT;
		const updatedLine = serializeTaskLine(fields, layout);
		const newLines =
			statusChange === "completes" && targetStatus
				? completeLine(context, updatedLine, location.path, targetStatus.symbol)
				: [updatedLine];
		return {
			fileText: replaceLines(fileText, index, 1, newLines),
			result: writtenLinesAt(location.path, index, newLines),
		};
	});
	return pendingWrite(location.path, written);
}

function classifyStatusChange(
	currentType: string,
	target: ConfiguredStatus | undefined,
): StatusChange {
	if (target?.type === DONE_TYPE && currentType !== DONE_TYPE) return "completes";
	if (target && target.type !== DONE_TYPE && currentType === DONE_TYPE) return "reopens";
	return "plain";
}

function applyChanges(
	fields: TaskLineFields,
	changes: UpdateTaskInput,
	statusChange: StatusChange,
): TaskLineFields {
	const { dates = {}, status, ...otherChanges } = changes;
	const updated = { ...fields, ...otherChanges, dates: { ...fields.dates, ...dates } };
	if (status !== undefined && statusChange !== "completes") updated.status = status;
	if (statusChange === "reopens" && dates.done === undefined) updated.dates.done = null;
	return updated;
}

/**
 * Toggles until a line has `symbol`, as clicking the checkbox repeatedly would, since a status
 * cycle may pass through others (such as in progress) before done.
 */
function completeLine(
	context: ExtensionContext,
	lineText: string,
	path: string,
	symbol: string,
): string[] {
	const passedSymbols = [readStatusSymbol(lineText)];
	let toggled = toggleLine(context, lineText, path);
	while (toggled.length === 1) {
		const reachedSymbol = readStatusSymbol(toggled[0]);
		if (reachedSymbol === symbol || passedSymbols.includes(reachedSymbol)) break;
		passedSymbols.push(reachedSymbol);
		toggled = toggleLine(context, toggled[0], path);
	}

	const reachedSymbols = toggled.map((line) => readStatusSymbol(line));
	if (toggled.length > 0 && !reachedSymbols.includes(symbol)) {
		const passed = [...passedSymbols, ...reachedSymbols]
			.map((passedSymbol) => `[${passedSymbol}]`)
			.join(" → ");
		throw new TaskApiError(
			TaskErrorCode.StatusNotReachable,
			`Toggling this task with Tasks goes ${passed} and never reaches [${symbol}].`,
		);
	}
	return toggled;
}
