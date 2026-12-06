import { indexDependencies } from "../taskDependencies";
import type { TaskDto } from "../taskDto";
import { compareTasks } from "./compareTasks";
import { type GlobalQueryFilter, isExcludedByGlobalQuery } from "./globalQuery";
import { matchesTaskQuery } from "./matchTask";
import type { TaskQuery } from "./parseTaskQuery";
import { type PartialTaskDto, pickTaskFields } from "./pickTaskFields";

export interface TaskSelection {
	total: number;
	offset: number;
	limit: number;
	nextOffset: number | null;
	truncated: boolean;
	tasks: PartialTaskDto[];
	ignoredGlobalQuery: string[];
}

export function selectTasks(
	tasks: TaskDto[],
	query: TaskQuery,
	globalQuery: GlobalQueryFilter,
	today: string,
): TaskSelection {
	const matchContext = { today, dependencies: indexDependencies(tasks) };
	const matching = tasks
		.filter((task) => !isExcludedByGlobalQuery(task, globalQuery))
		.filter((task) => matchesTaskQuery(task, query, matchContext))
		.sort(compareTasks(query.sort));
	const page = matching.slice(query.offset, query.offset + query.limit);
	const pageEnd = query.offset + page.length;
	return {
		total: matching.length,
		offset: query.offset,
		limit: query.limit,
		nextOffset: pageEnd < matching.length ? pageEnd : null,
		truncated: false,
		tasks: page.map((task) => pickTaskFields(task, query.fields)),
		ignoredGlobalQuery: globalQuery.ignoredLines,
	};
}
