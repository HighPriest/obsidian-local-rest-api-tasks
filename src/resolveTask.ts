import type { TFile } from "obsidian";

import type { ExtensionContext } from "./context";
import { staleTaskIdError, TaskApiError } from "./taskApiError";
import { hashLine, parseTaskKey, type TaskKey, type TaskLocation } from "./taskId";
import type { ConfiguredStatus, TasksPluginTask, TasksSource } from "./tasksSource";

const COLD_CACHE_RETRY_AFTER_SECONDS = 5;

export function ensureTasksAvailable(tasksSource: TasksSource): void {
	if (tasksSource.state() === "unavailable") {
		throw new TaskApiError(
			503,
			"tasks_unavailable",
			"The Obsidian Tasks plugin is not enabled.",
		);
	}
}

export function ensureTasksReady(tasksSource: TasksSource): void {
	ensureTasksAvailable(tasksSource);
	if (tasksSource.state() === "cold") {
		throw new TaskApiError(
			503,
			"tasks_cache_cold",
			"The Tasks plugin is still indexing the vault.",
			COLD_CACHE_RETRY_AFTER_SECONDS,
		);
	}
}

export function parseTaskKeyOrThrow(key: string): TaskKey {
	const taskKey = parseTaskKey(key);
	if (!taskKey) {
		throw new TaskApiError(
			400,
			"invalid_task_id",
			`"${key}" is neither a task id nor a Tasks id.`,
		);
	}
	return taskKey;
}

export function getNoteFile(context: ExtensionContext, path: string): TFile {
	const file = context.app.vault.getFileByPath(path);
	if (!file) throw new TaskApiError(404, "note_not_found", `The note "${path}" does not exist.`);
	return file;
}

export function findTaskByTasksId(tasks: TasksPluginTask[], tasksId: string): TasksPluginTask {
	const matches = tasks.filter((task) => task.id === tasksId);
	if (matches.length === 0) {
		throw new TaskApiError(404, "task_not_found", `No task has the Tasks id "${tasksId}".`);
	}
	if (matches.length > 1) {
		throw new TaskApiError(
			409,
			"ambiguous_task_id",
			`${matches.length} tasks share the Tasks id "${tasksId}".`,
		);
	}
	return matches[0];
}

export function findTaskByLocation(
	context: ExtensionContext,
	tasks: TasksPluginTask[],
	location: TaskLocation,
): TasksPluginTask {
	getNoteFile(context, location.path);

	const tasksInNote = tasks.filter((task) => task.taskLocation.path === location.path);
	const atLine = tasksInNote.find((task) => task.taskLocation.lineNumber + 1 === location.line);
	if (atLine && hashLine(atLine.originalMarkdown) === location.lineHash) return atLine;

	const sameText = tasksInNote.filter(
		(task) => hashLine(task.originalMarkdown) === location.lineHash,
	);
	if (sameText.length === 1) return sameText[0];
	throw staleTaskIdError(location);
}

export function resolveTask(context: ExtensionContext, taskKey: TaskKey): TasksPluginTask {
	const tasks = context.tasksSource.tasks();
	return taskKey.kind === "tasksId"
		? findTaskByTasksId(tasks, taskKey.tasksId)
		: findTaskByLocation(context, tasks, taskKey.location);
}

/** Where to find the task in its note; a location key is used as it is, without the cache. */
export function resolveTaskLocation(context: ExtensionContext, taskKey: TaskKey): TaskLocation {
	if (taskKey.kind === "location") return taskKey.location;
	return locationOf(findTaskByTasksId(context.tasksSource.tasks(), taskKey.tasksId));
}

export function locationOf(task: TasksPluginTask): TaskLocation {
	return {
		path: task.taskLocation.path,
		line: task.taskLocation.lineNumber + 1,
		lineHash: hashLine(task.originalMarkdown),
	};
}

export async function findStatus(
	context: ExtensionContext,
	symbol: string,
): Promise<ConfiguredStatus> {
	const status = (await context.tasksSource.statuses()).find(
		(candidate) => candidate.symbol === symbol,
	);
	if (!status) {
		throw new TaskApiError(
			400,
			"unknown_status",
			`No status with the symbol "${symbol}" is configured in Tasks.`,
		);
	}
	return status;
}
