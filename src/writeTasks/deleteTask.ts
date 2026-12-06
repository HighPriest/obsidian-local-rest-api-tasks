import type { ExtensionContext } from "../context";
import { countNestedLines } from "../noteStructure";
import {
	ensureTasksReady,
	getNoteFile,
	parseTaskKeyOrThrow,
	resolveTaskLocation,
} from "../resolveTask";
import { TaskApiError, TaskErrorCode } from "../taskApiError";
import { parseDeleteTaskOptions } from "../taskInput";
import { locateTaskLine, readLines, replaceLines } from "../writer";
import { processNote } from "./noteWrite";

export interface DeletedLine {
	line: number;
	raw: string;
}

export interface TaskDeleteResult {
	deleted: DeletedLine[];
}

export async function deleteTask(
	context: ExtensionContext,
	key: string,
	query: unknown,
): Promise<TaskDeleteResult> {
	const taskKey = parseTaskKeyOrThrow(key);
	const { cascade } = parseDeleteTaskOptions(query);
	ensureTasksReady(context.tasksSource);
	const location = resolveTaskLocation(context, taskKey);
	const file = getNoteFile(context, location.path);

	const deleted = await processNote(context, file, (fileText) => {
		const index = locateTaskLine(fileText, location);
		const lines = readLines(fileText);
		const nestedCount = countNestedLines(lines, index);
		if (nestedCount > 0 && !cascade) {
			throw new TaskApiError(
				TaskErrorCode.TaskHasSubtasks,
				`The task has ${nestedCount} nested line(s) below it. ` +
					"Delete them with it by passing cascade=true.",
			);
		}

		const removedCount = 1 + nestedCount;
		return {
			fileText: replaceLines(fileText, index, removedCount, []),
			result: lines
				.slice(index, index + removedCount)
				.map((raw, offset) => ({ line: index + 1 + offset, raw })),
		};
	});
	return { deleted };
}
