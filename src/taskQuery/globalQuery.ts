import type { TaskDto } from "../taskDto";

export interface GlobalQueryFilter {
	excludedPathFragments: string[];
	ignoredLines: string[];
}

export const NO_GLOBAL_QUERY: GlobalQueryFilter = { excludedPathFragments: [], ignoredLines: [] };

const PATH_EXCLUSION = /^path does not include (.+)$/i;
const COMMENT_PREFIX = "#";

export function parseGlobalQuery(globalQuery: string): GlobalQueryFilter {
	const filter: GlobalQueryFilter = { excludedPathFragments: [], ignoredLines: [] };
	for (const rawLine of globalQuery.split("\n")) {
		const line = rawLine.trim();
		if (line === "" || line.startsWith(COMMENT_PREFIX)) continue;

		const exclusion = PATH_EXCLUSION.exec(line);
		if (exclusion) filter.excludedPathFragments.push(exclusion[1].trim());
		else filter.ignoredLines.push(line);
	}
	return filter;
}

export function isExcludedByGlobalQuery(task: TaskDto, filter: GlobalQueryFilter): boolean {
	const path = task.path.toLowerCase();
	return filter.excludedPathFragments.some((fragment) => path.includes(fragment.toLowerCase()));
}
