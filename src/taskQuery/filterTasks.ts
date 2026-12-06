import { indexDependencies } from "../taskDependencies";
import type { TaskDto } from "../taskDto";
import { type GlobalQueryFilter, isExcludedByGlobalQuery } from "./globalQuery";
import { matchesTaskFilter } from "./matchTask";
import type { TaskFilter } from "./parseTaskQuery";

/** Dependencies are judged against every task, so a filtered-out task still blocks. */
export function filterTasks(
	tasks: TaskDto[],
	filter: TaskFilter,
	globalQuery: GlobalQueryFilter,
	today: string,
): TaskDto[] {
	const matchContext = { today, dependencies: indexDependencies(tasks) };
	return tasks
		.filter((task) => !isExcludedByGlobalQuery(task, globalQuery))
		.filter((task) => matchesTaskFilter(task, filter, matchContext));
}
