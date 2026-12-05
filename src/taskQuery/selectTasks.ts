import type { TaskDto } from "../taskDto";
import { compareTasks } from "./compareTasks";
import { type GlobalQueryFilter, isExcludedByGlobalQuery } from "./globalQuery";
import { matchesTaskQuery } from "./matchTask";
import type { TaskQuery } from "./parseTaskQuery";

export interface TaskSelection {
	total: number;
	offset: number;
	limit: number;
	tasks: TaskDto[];
	ignoredGlobalQuery: string[];
}

export function selectTasks(
	tasks: TaskDto[],
	query: TaskQuery,
	globalQuery: GlobalQueryFilter,
	today: string,
): TaskSelection {
	const matching = tasks
		.filter((task) => !isExcludedByGlobalQuery(task, globalQuery))
		.filter((task) => matchesTaskQuery(task, query, today))
		.sort(compareTasks(query.sort));
	return {
		total: matching.length,
		offset: query.offset,
		limit: query.limit,
		tasks: matching.slice(query.offset, query.offset + query.limit),
		ignoredGlobalQuery: globalQuery.ignoredLines,
	};
}
