import type { ExtensionContext } from "../context";
import {
	ensureTasksReady,
	getNoteFile,
	parseTaskKeyOrThrow,
	resolveTaskLocation,
} from "../resolveTask";
import { locateTaskLine, readLine, replaceLines } from "../writer";
import {
	finishTaskWrite,
	processNote,
	type TaskWriteResult,
	toggleLine,
	writtenLinesAt,
} from "./noteWrite";

export async function toggleTask(context: ExtensionContext, key: string): Promise<TaskWriteResult> {
	const taskKey = parseTaskKeyOrThrow(key);
	ensureTasksReady(context.tasksSource);
	const location = resolveTaskLocation(context, taskKey);
	const file = getNoteFile(context, location.path);

	const written = await processNote(context, file, (fileText) => {
		const index = locateTaskLine(fileText, location);
		const toggled = toggleLine(context, readLine(fileText, index), location.path);
		return {
			fileText: replaceLines(fileText, index, 1, toggled),
			result: writtenLinesAt(location.path, index, toggled),
		};
	});
	return finishTaskWrite(context, location.path, written);
}
