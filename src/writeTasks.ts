import type { ExtensionContext } from "./context";
import {
	ensureTasksReady,
	findTaskByTasksId,
	getNoteFile,
	parseTaskKeyOrThrow,
} from "./resolveTask";
import type { TaskDto } from "./taskDto";
import { encodeTaskId, hashLine, type TaskLocation } from "./taskId";
import type { TasksPluginTask } from "./tasksSource";
import { waitForCachedTasks, type WrittenLine } from "./waitForCachedTasks";
import { locateTaskLine, readLine, replaceLine } from "./writer";

export interface TaskWriteResult {
	written: WrittenLine[];
	tasks: TaskDto[];
}

export async function toggleTask(context: ExtensionContext, key: string): Promise<TaskWriteResult> {
	const taskKey = parseTaskKeyOrThrow(key);
	ensureTasksReady(context.tasksSource);
	const location =
		taskKey.kind === "location"
			? taskKey.location
			: locationOf(findTaskByTasksId(context.tasksSource.tasks(), taskKey.tasksId));
	const file = getNoteFile(context, location.path);

	let written: WrittenLine[] = [];
	await context.app.vault.process(file, (fileText) => {
		const index = locateTaskLine(fileText, location);
		const toggled = context.tasksSource.toggle(readLine(fileText, index), location.path);
		const replacementLines = toggled === "" ? [] : toggled.split("\n");
		written = replacementLines.map((raw, offset) => {
			const line = index + 1 + offset;
			return { id: encodeTaskId(location.path, line, raw), line, raw };
		});
		return replaceLine(fileText, index, replacementLines);
	});

	const tasks = await waitForCachedTasks(context.tasksSource, location.path, written);
	return { written, tasks };
}

function locationOf(task: TasksPluginTask): TaskLocation {
	return {
		path: task.taskLocation.path,
		line: task.taskLocation.lineNumber + 1,
		lineHash: hashLine(task.originalMarkdown),
	};
}
