import type { ExtensionContext } from "./context";
import {
	ensureTasksAvailable,
	ensureTasksReady,
	findTaskByLocation,
	findTaskByTasksId,
	parseTaskKeyOrThrow,
} from "./resolveTask";
import { type TaskDto, toTaskDto } from "./taskDto";
import {
	NO_GLOBAL_QUERY,
	parseGlobalQuery,
	parseTaskQuery,
	selectTasks,
	type TaskSelection,
} from "./taskQuery";
import { type ConfiguredStatus, isTasksPluginTask, type TasksPluginTask } from "./tasksSource";

export interface TaskDetailDto extends TaskDto {
	parentTask: TaskDto | null;
	childTasks: TaskDto[];
}

export interface NoteTasksDto {
	path: string;
	tasks: TaskDto[];
}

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
	const taskKey = parseTaskKeyOrThrow(key);
	ensureTasksReady(context.tasksSource);

	const tasks = context.tasksSource.tasks();
	const task =
		taskKey.kind === "tasksId"
			? findTaskByTasksId(tasks, taskKey.tasksId)
			: findTaskByLocation(context, tasks, taskKey.location);
	return toTaskDetailDto(task);
}

export async function listStatuses(
	context: ExtensionContext,
): Promise<{ statuses: ConfiguredStatus[] }> {
	ensureTasksAvailable(context.tasksSource);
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

function toTaskDetailDto(task: TasksPluginTask): TaskDetailDto {
	const parentTask = task.findClosestParentTask();
	return {
		...toTaskDto(task),
		parentTask: parentTask ? toTaskDto(parentTask) : null,
		childTasks: task.children.filter(isTasksPluginTask).map(toTaskDto),
	};
}
