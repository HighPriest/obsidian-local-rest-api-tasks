import type { TaskDto, TaskPriority } from "../taskDto";
import { earliestHappensDate } from "./happensDates";
import type { SortKey } from "./parseTaskQuery";

type TaskComparator = (first: TaskDto, second: TaskDto) => number;

const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
	lowest: 0,
	low: 1,
	none: 2,
	medium: 3,
	high: 4,
	highest: 5,
};

const STATUS_TYPE_ORDER = [
	"IN_PROGRESS",
	"TODO",
	"ON_HOLD",
	"DONE",
	"CANCELLED",
	"NON_TASK",
	"EMPTY",
];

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
			return direction * (PRIORITY_WEIGHT[first.priority] - PRIORITY_WEIGHT[second.priority]);
		case "urgency":
			return compareMissingLast(first.urgency, second.urgency, direction);
		case "status":
			return direction * (statusRank(first) - statusRank(second));
		case "description":
			return (
				direction *
				first.description.toLowerCase().localeCompare(second.description.toLowerCase())
			);
		case "path":
			return direction * compareLocation(first, second);
		case "happens":
			return compareMissingLast(
				earliestHappensDate(first),
				earliestHappensDate(second),
				direction,
			);
		default:
			return compareMissingLast(first.dates[field], second.dates[field], direction);
	}
}

function statusRank(task: TaskDto): number {
	const rank = STATUS_TYPE_ORDER.indexOf(task.status.type);
	return rank === -1 ? STATUS_TYPE_ORDER.length : rank;
}

function compareMissingLast<Value extends string | number>(
	first: Value | null,
	second: Value | null,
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
