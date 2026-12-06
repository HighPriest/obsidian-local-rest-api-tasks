import { isOpenTask, isOverdueTask, type TaskDto } from "../taskDto";

export const GROUP_BY_FIELDS = ["status", "priority", "path", "folder", "tag", "heading"] as const;
export type GroupByField = (typeof GROUP_BY_FIELDS)[number];

export interface TaskGroup {
	key: string | null;
	type?: string;
	symbol?: string;
	count: number;
}

export interface TaskCounts {
	total: number;
	open: number;
	overdue: number;
	dueToday: number;
	groups: TaskGroup[];
}

export interface TaskSummary extends TaskCounts {
	truncated: boolean;
	ignoredGlobalQuery: string[];
}

type GroupLabel = Omit<TaskGroup, "count">;

const GROUP_LABELS: Record<GroupByField, (task: TaskDto) => GroupLabel[]> = {
	status: ({ status }) => [{ key: status.name, type: status.type, symbol: status.symbol }],
	priority: (task) => [{ key: task.priority }],
	path: (task) => [{ key: task.path }],
	folder: (task) => [{ key: folderOf(task.path) }],
	tag: (task) =>
		task.tags.length === 0 ? [{ key: null }] : [...new Set(task.tags)].map((key) => ({ key })),
	heading: (task) => [{ key: task.heading }],
};

export function summarizeTasks(
	tasks: TaskDto[],
	groupBy: GroupByField | undefined,
	today: string,
): TaskCounts {
	const openTasks = tasks.filter(isOpenTask);
	return {
		total: tasks.length,
		open: openTasks.length,
		overdue: openTasks.filter((task) => isOverdueTask(task, today)).length,
		dueToday: openTasks.filter((task) => task.dates.due === today).length,
		groups: groupBy ? groupTasks(tasks, GROUP_LABELS[groupBy]) : [],
	};
}

function groupTasks(tasks: TaskDto[], labelsOf: (task: TaskDto) => GroupLabel[]): TaskGroup[] {
	const groups = new Map<string | null, TaskGroup>();
	for (const label of tasks.flatMap(labelsOf)) {
		const group = groups.get(label.key) ?? { ...label, count: 0 };
		group.count += 1;
		groups.set(label.key, group);
	}
	return [...groups.values()].sort(compareGroups);
}

function compareGroups(first: TaskGroup, second: TaskGroup): number {
	if (first.count !== second.count) return second.count - first.count;
	if (first.key === null || second.key === null) return first.key === null ? 1 : -1;
	return first.key.localeCompare(second.key);
}

function folderOf(path: string): string {
	return path.slice(0, path.lastIndexOf("/") + 1) || "/";
}
