import type { ExtensionContext } from "./context";
import {
	ensureTasksAvailable,
	ensureTasksReady,
	parseTaskKeyOrThrow,
	resolveTask,
} from "./resolveTask";
import { type DependencyLinks, linkDependencies } from "./taskDependencies";
import { type TaskDto, toTaskDto } from "./taskDto";
import {
	NO_GLOBAL_QUERY,
	parseGlobalQuery,
	parseNoteTasksFields,
	parseTaskQuery,
	type PartialTaskDto,
	pickTaskFields,
	selectTasks,
	type TaskSelection,
} from "./taskQuery";
import { type ConfiguredStatus, isTasksPluginTask, type TasksPluginTask } from "./tasksSource";

export interface TaskDetailDto extends TaskDto, DependencyLinks {
	parentTask: TaskDto | null;
	childTasks: TaskDto[];
	truncated: boolean;
}

export interface NoteTasksDto {
	path: string;
	tasks: PartialTaskDto[];
}

export async function listTasks(
	context: ExtensionContext,
	params: unknown,
): Promise<TaskSelection> {
	const query = parseTaskQuery(params, context.today());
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
	const allTasks = context.tasksSource.tasks().map(toTaskDto);
	return toTaskDetailDto(resolveTask(context, taskKey), allTasks);
}

export async function listStatuses(
	context: ExtensionContext,
): Promise<{ statuses: ConfiguredStatus[] }> {
	ensureTasksAvailable(context.tasksSource);
	return { statuses: await context.tasksSource.statuses() };
}

export function listNoteTasks(
	context: ExtensionContext,
	path: string,
	params: unknown,
): NoteTasksDto {
	const fields = parseNoteTasksFields(params);
	ensureTasksReady(context.tasksSource);
	const tasks = context.tasksSource
		.tasks()
		.filter((task) => task.taskLocation.path === path)
		.map(toTaskDto)
		.sort((first, second) => first.line - second.line)
		.map((task) => pickTaskFields(task, fields));
	return { path, tasks };
}

function toTaskDetailDto(task: TasksPluginTask, allTasks: TaskDto[]): TaskDetailDto {
	const parentTask = task.findClosestParentTask();
	const taskDto = toTaskDto(task);
	return {
		...taskDto,
		parentTask: parentTask ? toTaskDto(parentTask) : null,
		childTasks: task.children.filter(isTasksPluginTask).map(toTaskDto),
		...linkDependencies(taskDto, allTasks),
		truncated: false,
	};
}
