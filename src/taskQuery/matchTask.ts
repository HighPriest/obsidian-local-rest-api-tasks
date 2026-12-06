import type { DependencyIndex } from "../taskDependencies";
import { isOpenTask, type TaskDto } from "../taskDto";
import { happensDates } from "./happensDates";
import type { DateRange, TaskQuery } from "./parseTaskQuery";

export interface MatchContext {
	today: string;
	dependencies: DependencyIndex;
}

export function matchesTaskQuery(
	task: TaskDto,
	query: TaskQuery,
	{ today, dependencies }: MatchContext,
): boolean {
	return (
		passesListFilter(query.statuses, query.excludedStatuses, (status) =>
			hasStatus(task, status),
		) &&
		passesListFilter(query.pathPrefixes, query.excludedPathPrefixes, (prefix) =>
			task.path.startsWith(prefix),
		) &&
		passesListFilter(query.tags, query.excludedTags, (tag) => hasTag(task, tag)) &&
		passesListFilter(query.headings, [], (heading) => hasHeading(task, heading)) &&
		passesListFilter(query.priorities, [], (priority) => task.priority === priority) &&
		passesFlag(query.open, isOpenTask(task)) &&
		passesFlag(query.recurring, task.recurrence !== null) &&
		passesFlag(query.blocked, dependencies.isBlocked(task)) &&
		passesFlag(query.blocking, dependencies.isBlocking(task)) &&
		passesFlag(query.overdue, isOverdue(task, today)) &&
		matchesText(task, query.text) &&
		query.dateRanges.every((range) => matchesDateRange(task, range)) &&
		query.requiredDates.every((field) => task.dates[field] !== null) &&
		query.absentDates.every((field) => task.dates[field] === null)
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

function isOverdue(task: TaskDto, today: string): boolean {
	const due = task.dates.due;
	return due !== null && due < today && isOpenTask(task);
}
