import type { TaskDetailDto } from "../readTasks";
import type { TaskSelection, TaskSummary } from "../taskQuery";
import { toToolText } from "./toolParts";

/** About 10k tokens, which MCP clients accept as one tool result. */
export const RESULT_CHARACTER_BUDGET = 40_000;

export function fitSelectionToBudget(
	selection: TaskSelection,
	budget = RESULT_CHARACTER_BUDGET,
): TaskSelection {
	if (selection.tasks.length <= 1 || fitsBudget(selection, budget)) return selection;
	const keptCount = largestFittingCount(1, selection.tasks.length - 1, (count) =>
		fitsBudget(truncateSelection(selection, count), budget),
	);
	return truncateSelection(selection, keptCount);
}

function truncateSelection(selection: TaskSelection, keptCount: number): TaskSelection {
	return {
		...selection,
		nextOffset: selection.offset + keptCount,
		truncated: true,
		tasks: selection.tasks.slice(0, keptCount),
	};
}

export function fitDetailToBudget(
	detail: TaskDetailDto,
	budget = RESULT_CHARACTER_BUDGET,
): TaskDetailDto {
	const longestList = Math.max(
		detail.childTasks.length,
		detail.blockedBy.length,
		detail.blocking.length,
	);
	if (longestList === 0 || fitsBudget(detail, budget)) return detail;
	const keptCount = largestFittingCount(0, longestList - 1, (count) =>
		fitsBudget(truncateDetail(detail, count), budget),
	);
	return truncateDetail(detail, keptCount);
}

/** Keeps at most `keptCount` tasks in each related-task list. */
function truncateDetail(detail: TaskDetailDto, keptCount: number): TaskDetailDto {
	return {
		...detail,
		childTasks: detail.childTasks.slice(0, keptCount),
		blockedBy: detail.blockedBy.slice(0, keptCount),
		blocking: detail.blocking.slice(0, keptCount),
		truncated: true,
	};
}

export function fitSummaryToBudget(
	summary: TaskSummary,
	budget = RESULT_CHARACTER_BUDGET,
): TaskSummary {
	if (summary.groups.length === 0 || fitsBudget(summary, budget)) return summary;
	const keptCount = largestFittingCount(0, summary.groups.length - 1, (count) =>
		fitsBudget(truncateSummary(summary, count), budget),
	);
	return truncateSummary(summary, keptCount);
}

function truncateSummary(summary: TaskSummary, keptCount: number): TaskSummary {
	return { ...summary, groups: summary.groups.slice(0, keptCount), truncated: true };
}

function fitsBudget(value: unknown, budget: number): boolean {
	return toToolText(value).length <= budget;
}

/** Binary search that relies on every count below a fitting count fitting too. */
function largestFittingCount(
	minCount: number,
	maxCount: number,
	fits: (count: number) => boolean,
): number {
	let lowest = minCount;
	let highest = maxCount;
	while (lowest < highest) {
		const middle = Math.ceil((lowest + highest) / 2);
		if (fits(middle)) lowest = middle;
		else highest = middle - 1;
	}
	return lowest;
}
