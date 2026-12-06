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
	filterTasks,
	NO_GLOBAL_QUERY,
	parseGlobalQuery,
	parseNoteTasksFields,
	parseTaskQuery,
	parseTaskSummaryQuery,
	type PartialTaskDto,
	pickTaskFields,
	selectTasks,
	summarizeTasks,
	type TaskSelection,
	type TaskSummary,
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

	const globalQuery = await loadGlobalQuery(context, query.respectGlobalQuery);
	const tasks = context.tasksSource.tasks().map(toTaskDto);
	return selectTasks(tasks, query, globalQuery, context.today());
}

export async function summarizeTaskList(
	context: ExtensionContext,
	params: unknown,
): Promise<TaskSummary> {
	const { filter, groupBy } = parseTaskSummaryQuery(params, context.today());
	ensureTasksReady(context.tasksSource);

	const globalQuery = await loadGlobalQuery(context, filter.respectGlobalQuery);
	const tasks = context.tasksSource.tasks().map(toTaskDto);
	const matching = filterTasks(tasks, filter, globalQuery, context.today());
	return {
		...summarizeTasks(matching, groupBy, context.today()),
		truncated: false,
		ignoredGlobalQuery: globalQuery.ignoredLines,
	};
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

async function loadGlobalQuery(context: ExtensionContext, respectGlobalQuery: boolean) {
	return respectGlobalQuery
		? parseGlobalQuery(await context.tasksSource.globalQuery())
		: NO_GLOBAL_QUERY;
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
