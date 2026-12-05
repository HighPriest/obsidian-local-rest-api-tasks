import type { TaskDto } from "../taskDto";
import type { DateRange, TaskQuery } from "./parseTaskQuery";

const CLOSED_STATUS_TYPES = new Set(["DONE", "CANCELLED", "NON_TASK"]);

export function matchesTaskQuery(task: TaskDto, query: TaskQuery, today: string): boolean {
	return (
		matchesStatus(task, query.statuses) &&
		(query.pathPrefix === undefined || task.path.startsWith(query.pathPrefix)) &&
		matchesTags(task, query.tags) &&
		matchesText(task, query.text) &&
		(query.priorities.length === 0 || query.priorities.includes(task.priority)) &&
		query.dateRanges.every((range) => matchesDateRange(task, range)) &&
		(query.overdue === undefined || isOverdue(task, today) === query.overdue) &&
		query.requiredDates.every((field) => task.dates[field] !== null)
	);
}

function matchesStatus(task: TaskDto, statuses: string[]): boolean {
	if (statuses.length === 0) return true;
	const { symbol, type, name } = task.status;
	return statuses.some((status) => {
		const normalized = status.trim().toLowerCase();
		return (
			status === symbol ||
			normalized === type.toLowerCase() ||
			normalized === name.toLowerCase()
		);
	});
}

function matchesTags(task: TaskDto, tags: string[]): boolean {
	if (tags.length === 0) return true;
	const taskTags = task.tags.map(normalizeTag);
	return tags
		.map(normalizeTag)
		.some((tag) =>
			taskTags.some((taskTag) => taskTag === tag || taskTag.startsWith(`${tag}/`)),
		);
}

function normalizeTag(tag: string): string {
	return (tag.startsWith("#") ? tag : `#${tag}`).toLowerCase();
}

function matchesText(task: TaskDto, text: string | undefined): boolean {
	return text === undefined || task.description.toLowerCase().includes(text.toLowerCase());
}

function matchesDateRange(task: TaskDto, range: DateRange): boolean {
	const date = task.dates[range.field];
	if (date === null) return false;
	return (
		(range.before === undefined || date < range.before) &&
		(range.after === undefined || date > range.after) &&
		(range.on === undefined || date === range.on)
	);
}

function isOverdue(task: TaskDto, today: string): boolean {
	const due = task.dates.due;
	return due !== null && due < today && !CLOSED_STATUS_TYPES.has(task.status.type);
}
