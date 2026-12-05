import type { ExtensionContext } from "./context";
import { TaskApiError } from "./taskApiError";
import { type TaskDto, toTaskDto } from "./taskDto";
import { hashLine, parseTaskKey, type TaskLocation } from "./taskId";
import {
	NO_GLOBAL_QUERY,
	parseGlobalQuery,
	parseTaskQuery,
	selectTasks,
	type TaskSelection,
} from "./taskQuery";
import {
	type ConfiguredStatus,
	isTasksPluginTask,
	type TasksPluginTask,
	type TasksSource,
} from "./tasksSource";

export interface TaskDetailDto extends TaskDto {
	parentTask: TaskDto | null;
	childTasks: TaskDto[];
}

export interface NoteTasksDto {
	path: string;
	tasks: TaskDto[];
}

const COLD_CACHE_RETRY_AFTER_SECONDS = 5;

export async function listTasks(
	context: ExtensionContext,
	params: unknown,
): Promise<TaskSelection> {
	const query = parseTaskQuery(params);
	ensureTasksReady(context.tasksSource);

	const globalQuery = query.respectGlobalQuery
		? parseGlobalQuery(await context.tasksSource.globalQuery())
		: NO_GLOBAL_QUERY;
	const tasks = context.tasksSource.tasks().map(toTaskDto);
	return selectTasks(tasks, query, globalQuery, context.today());
}

export function getTask(context: ExtensionContext, key: string): TaskDetailDto {
	const taskKey = parseTaskKey(key);
	if (!taskKey) {
		throw new TaskApiError(
			400,
			"invalid_task_id",
			`"${key}" is neither a task id nor a Tasks id.`,
		);
	}
	ensureTasksReady(context.tasksSource);

	const tasks = context.tasksSource.tasks();
	const task =
		taskKey.kind === "tasksId"
			? findByTasksId(tasks, taskKey.tasksId)
			: findByLocation(context, tasks, taskKey.location);
	return toTaskDetailDto(task);
}

export async function listStatuses(
	context: ExtensionContext,
): Promise<{ statuses: ConfiguredStatus[] }> {
	if (context.tasksSource.state() === "unavailable") throw tasksUnavailableError();
	return { statuses: await context.tasksSource.statuses() };
}

export function listNoteTasks(context: ExtensionContext, path: string): NoteTasksDto {
	ensureTasksReady(context.tasksSource);
	const tasks = context.tasksSource
		.tasks()
		.filter((task) => task.taskLocation.path === path)
		.map(toTaskDto)
		.sort((first, second) => first.line - second.line);
	return { path, tasks };
}

function ensureTasksReady(tasksSource: TasksSource): void {
	const state = tasksSource.state();
	if (state === "unavailable") throw tasksUnavailableError();
	if (state === "cold") {
		throw new TaskApiError(
			503,
			"tasks_cache_cold",
			"The Tasks plugin is still indexing the vault.",
			COLD_CACHE_RETRY_AFTER_SECONDS,
		);
	}
}

function tasksUnavailableError(): TaskApiError {
	return new TaskApiError(503, "tasks_unavailable", "The Obsidian Tasks plugin is not enabled.");
}

function findByTasksId(tasks: TasksPluginTask[], tasksId: string): TasksPluginTask {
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

function findByLocation(
	context: ExtensionContext,
	tasks: TasksPluginTask[],
	location: TaskLocation,
): TasksPluginTask {
	if (!context.app.vault.getFileByPath(location.path)) {
		throw new TaskApiError(
			404,
			"note_not_found",
			`The note "${location.path}" does not exist.`,
		);
	}

	const tasksInNote = tasks.filter((task) => task.taskLocation.path === location.path);
	const atLine = tasksInNote.find((task) => task.taskLocation.lineNumber + 1 === location.line);
	if (atLine && hashLine(atLine.originalMarkdown) === location.lineHash) return atLine;

	const sameText = tasksInNote.filter(
		(task) => hashLine(task.originalMarkdown) === location.lineHash,
	);
	if (sameText.length === 1) return sameText[0];

	throw new TaskApiError(
		409,
		"stale_task_id",
		`The task at ${location.path}:${location.line} changed since its id was issued. ` +
			"List the tasks again.",
	);
}

function toTaskDetailDto(task: TasksPluginTask): TaskDetailDto {
	const parentTask = task.findClosestParentTask();
	return {
		...toTaskDto(task),
		parentTask: parentTask ? toTaskDto(parentTask) : null,
		childTasks: task.children.filter(isTasksPluginTask).map(toTaskDto),
	};
}
