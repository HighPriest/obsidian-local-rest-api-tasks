import { encodeTaskId } from "./taskId";
import type { TasksPluginDate, TasksPluginTask } from "./tasksSource";

export const TASK_PRIORITIES = ["highest", "high", "medium", "none", "low", "lowest"] as const;

export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export interface TaskStatusDto {
	symbol: string;
	name: string;
	type: string;
}

export interface TaskDatesDto {
	due: string | null;
	scheduled: string | null;
	start: string | null;
	created: string | null;
	done: string | null;
	cancelled: string | null;
}

export const TASK_DATE_FIELDS = [
	"due",
	"scheduled",
	"start",
	"created",
	"done",
	"cancelled",
] as const satisfies readonly (keyof TaskDatesDto)[];

export type TaskDateField = (typeof TASK_DATE_FIELDS)[number];

export interface TaskDto {
	id: string;
	path: string;
	line: number;
	status: TaskStatusDto;
	description: string;
	tags: string[];
	priority: TaskPriority;
	urgency: number | null;
	dates: TaskDatesDto;
	recurrence: string | null;
	onCompletion: string | null;
	taskId: string | null;
	dependsOn: string[];
	blockLink: string | null;
	heading: string | null;
	raw: string;
}

export const TASK_FIELDS = [
	"id",
	"path",
	"line",
	"status",
	"description",
	"tags",
	"priority",
	"urgency",
	"dates",
	"recurrence",
	"onCompletion",
	"taskId",
	"dependsOn",
	"blockLink",
	"heading",
	"raw",
] as const satisfies readonly (keyof TaskDto)[];

export type TaskField = (typeof TASK_FIELDS)[number];

const CLOSED_STATUS_TYPES = new Set(["DONE", "CANCELLED", "NON_TASK"]);

/** Open means not done in Tasks' sense: not done, cancelled or a non-task. */
export function isOpenTask(task: TaskDto): boolean {
	return !CLOSED_STATUS_TYPES.has(task.status.type);
}

export function isOverdueTask(task: TaskDto, today: string): boolean {
	const due = task.dates.due;
	return due !== null && due < today && isOpenTask(task);
}

const PRIORITY_BY_TASKS_CODE: Record<string, TaskPriority> = {
	"0": "highest",
	"1": "high",
	"2": "medium",
	"3": "none",
	"4": "low",
	"5": "lowest",
};

export function toTaskDto(task: TasksPluginTask): TaskDto {
	const { path, lineNumber, precedingHeader } = task.taskLocation;
	const line = lineNumber + 1;
	return {
		id: encodeTaskId(path, line, task.originalMarkdown),
		path,
		line,
		status: { symbol: task.status.symbol, name: task.status.name, type: task.status.type },
		description: task.description,
		tags: [...task.tags],
		priority: PRIORITY_BY_TASKS_CODE[task.priority] ?? "none",
		urgency: typeof task.urgency === "number" ? task.urgency : null,
		dates: {
			due: formatDate(task.dueDate),
			scheduled: formatDate(task.scheduledDate),
			start: formatDate(task.startDate),
			created: formatDate(task.createdDate),
			done: formatDate(task.doneDate),
			cancelled: formatDate(task.cancelledDate),
		},
		recurrence: task.recurrence?.toText() ?? null,
		onCompletion: task.onCompletion || null,
		taskId: task.id || null,
		dependsOn: [...task.dependsOn],
		blockLink: task.blockLink.trim() || null,
		heading: precedingHeader,
		raw: task.originalMarkdown,
	};
}

function formatDate(date: TasksPluginDate | null): string | null {
	return date?.format("YYYY-MM-DD") ?? null;
}
