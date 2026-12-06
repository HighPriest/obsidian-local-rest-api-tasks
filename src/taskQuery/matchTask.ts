import type { DependencyIndex } from "../taskDependencies";
import { isOpenTask, isOverdueTask, type TaskDto } from "../taskDto";
import { happensDates } from "./happensDates";
import type { DateRange, TaskFilter } from "./parseTaskQuery";

export interface MatchContext {
	today: string;
	dependencies: DependencyIndex;
}

export function matchesTaskFilter(
	task: TaskDto,
	filter: TaskFilter,
	{ today, dependencies }: MatchContext,
): boolean {
	return (
		passesListFilter(filter.statuses, filter.excludedStatuses, (status) =>
			hasStatus(task, status),
		) &&
		passesListFilter(filter.pathPrefixes, filter.excludedPathPrefixes, (prefix) =>
			task.path.startsWith(prefix),
		) &&
		passesListFilter(filter.tags, filter.excludedTags, (tag) => hasTag(task, tag)) &&
		passesListFilter(filter.headings, [], (heading) => hasHeading(task, heading)) &&
		passesListFilter(filter.priorities, [], (priority) => task.priority === priority) &&
		passesFlag(filter.open, isOpenTask(task)) &&
		passesFlag(filter.recurring, task.recurrence !== null) &&
		passesFlag(filter.blocked, dependencies.isBlocked(task)) &&
		passesFlag(filter.blocking, dependencies.isBlocking(task)) &&
		passesFlag(filter.overdue, isOverdueTask(task, today)) &&
		matchesText(task, filter.text) &&
		filter.dateRanges.every((range) => matchesDateRange(task, range)) &&
		filter.requiredDates.every((field) => task.dates[field] !== null) &&
		filter.absentDates.every((field) => task.dates[field] === null)
	);
}

/** True when the task matches one of `included` (or `included` is empty) and none of `excluded`. */
function passesListFilter<Value>(
	included: Value[],
	excluded: Value[],
	matches: (value: Value) => boolean,
): boolean {
	return (included.length === 0 || included.some(matches)) && !excluded.some(matches);
}

function passesFlag(wanted: boolean | undefined, actual: boolean): boolean {
	return wanted === undefined || wanted === actual;
}

function hasStatus(task: TaskDto, status: string): boolean {
	const { symbol, type, name } = task.status;
	const normalized = status.trim().toLowerCase();
	return (
		status === symbol || normalized === type.toLowerCase() || normalized === name.toLowerCase()
	);
}

function hasTag(task: TaskDto, tag: string): boolean {
	const wanted = normalizeTag(tag);
	return task.tags
		.map(normalizeTag)
		.some((taskTag) => taskTag === wanted || taskTag.startsWith(`${wanted}/`));
}

function normalizeTag(tag: string): string {
	return (tag.startsWith("#") ? tag : `#${tag}`).toLowerCase();
}

function hasHeading(task: TaskDto, heading: string): boolean {
	return task.heading?.toLowerCase() === heading.toLowerCase();
}

function matchesText(task: TaskDto, text: string | undefined): boolean {
	return text === undefined || task.description.toLowerCase().includes(text.toLowerCase());
}

function matchesDateRange(task: TaskDto, range: DateRange): boolean {
	const dates = range.field === "happens" ? happensDates(task) : [task.dates[range.field]];
	return dates.some((date) => date !== null && isInRange(date, range));
}

function isInRange(date: string, range: DateRange): boolean {
	return (
		(range.before === undefined || date < range.before) &&
		(range.after === undefined || date > range.after) &&
		(range.on === undefined || date === range.on)
	);
}
