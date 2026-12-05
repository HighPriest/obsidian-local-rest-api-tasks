import type { TaskDto, TaskPriority } from "../taskDto";
import type { SortKey } from "./parseTaskQuery";

type TaskComparator = (first: TaskDto, second: TaskDto) => number;

const PRIORITY_RANK: Record<TaskPriority, number> = {
	highest: 0,
	high: 1,
	medium: 2,
	none: 3,
	low: 4,
	lowest: 5,
};

export function compareTasks(sortKeys: SortKey[]): TaskComparator {
	return (first, second) => {
		for (const sortKey of sortKeys) {
			const order = compareBySortKey(first, second, sortKey);
			if (order !== 0) return order;
		}
		return compareLocation(first, second);
	};
}

function compareBySortKey(first: TaskDto, second: TaskDto, { field, descending }: SortKey): number {
	const direction = descending ? -1 : 1;
	switch (field) {
		case "priority":
			return direction * (PRIORITY_RANK[first.priority] - PRIORITY_RANK[second.priority]);
		case "path":
			return direction * compareLocation(first, second);
		default:
			return compareDatesUndatedLast(first.dates[field], second.dates[field], direction);
	}
}

function compareDatesUndatedLast(
	first: string | null,
	second: string | null,
	direction: number,
): number {
	if (first === second) return 0;
	if (first === null) return 1;
	if (second === null) return -1;
	return direction * (first < second ? -1 : 1);
}

function compareLocation(first: TaskDto, second: TaskDto): number {
	return first.path.localeCompare(second.path) || first.line - second.line;
}
