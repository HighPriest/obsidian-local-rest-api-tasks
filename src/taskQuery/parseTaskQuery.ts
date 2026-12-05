import { z } from "zod";

import { TaskApiError } from "../taskApiError";
import type { TaskPriority } from "../taskDto";

const DATE_FIELDS = ["due", "scheduled", "start"] as const;
export type DateField = (typeof DATE_FIELDS)[number];

const SORT_FIELDS = ["due", "scheduled", "start", "priority", "path"] as const;
type SortField = (typeof SORT_FIELDS)[number];

const PRIORITIES = ["highest", "high", "medium", "none", "low", "lowest"] as const;

const MAX_LIMIT = 1000;
const DEFAULT_LIMIT = 100;

export interface DateRange {
	field: DateField;
	before?: string;
	after?: string;
	on?: string;
}

export interface SortKey {
	field: SortField;
	descending: boolean;
}

export interface TaskQuery {
	statuses: string[];
	pathPrefix?: string;
	tags: string[];
	text?: string;
	priorities: TaskPriority[];
	dateRanges: DateRange[];
	overdue?: boolean;
	requiredDates: DateField[];
	respectGlobalQuery: boolean;
	sort: SortKey[];
	limit: number;
	offset: number;
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be a YYYY-MM-DD date");
const booleanFlag = z.enum(["true", "false"]).transform((flag) => flag === "true");

function commaList<Item extends z.ZodTypeAny>(item: Item) {
	return z
		.string()
		.transform((list) => list.split(",").filter((entry) => entry !== ""))
		.pipe(z.array(item));
}

const trimmedCommaList = z
	.string()
	.transform((list) => list.split(",").map((entry) => entry.trim()))
	.pipe(z.array(z.string().min(1)));

const sortKey = z
	.string()
	.transform((key) => ({ field: key.replace(/^-/, ""), descending: key.startsWith("-") }))
	.pipe(z.object({ field: z.enum(SORT_FIELDS), descending: z.boolean() }));

const taskQueryParamsSchema = z
	.object({
		status: commaList(z.string()).optional(),
		path: z.string().min(1).optional(),
		tag: trimmedCommaList.optional(),
		text: z.string().min(1).optional(),
		priority: commaList(z.enum(PRIORITIES)).optional(),
		dueBefore: isoDate.optional(),
		dueAfter: isoDate.optional(),
		dueOn: isoDate.optional(),
		scheduledBefore: isoDate.optional(),
		scheduledAfter: isoDate.optional(),
		scheduledOn: isoDate.optional(),
		startBefore: isoDate.optional(),
		startAfter: isoDate.optional(),
		startOn: isoDate.optional(),
		overdue: booleanFlag.optional(),
		hasDate: commaList(z.enum(DATE_FIELDS)).optional(),
		respectGlobalQuery: booleanFlag.default("true"),
		sort: commaList(sortKey).optional(),
		limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
		offset: z.coerce.number().int().min(0).default(0),
	})
	.strict();

type TaskQueryParams = z.output<typeof taskQueryParamsSchema>;

export function parseTaskQuery(params: unknown): TaskQuery {
	const parsed = taskQueryParamsSchema.safeParse(params);
	if (!parsed.success) {
		const problems = parsed.error.issues.map(
			(issue) => `${issue.path.join(".") || "query"}: ${issue.message}`,
		);
		throw new TaskApiError(400, "invalid_query", problems.join("; "));
	}
	return toTaskQuery(parsed.data);
}

function toTaskQuery(params: TaskQueryParams): TaskQuery {
	return {
		statuses: params.status ?? [],
		pathPrefix: params.path,
		tags: params.tag ?? [],
		text: params.text,
		priorities: params.priority ?? [],
		dateRanges: toDateRanges(params),
		overdue: params.overdue,
		requiredDates: params.hasDate ?? [],
		respectGlobalQuery: params.respectGlobalQuery,
		sort: params.sort ?? [],
		limit: params.limit,
		offset: params.offset,
	};
}

function toDateRanges(params: TaskQueryParams): DateRange[] {
	const ranges: DateRange[] = [
		{ field: "due", before: params.dueBefore, after: params.dueAfter, on: params.dueOn },
		{
			field: "scheduled",
			before: params.scheduledBefore,
			after: params.scheduledAfter,
			on: params.scheduledOn,
		},
		{
			field: "start",
			before: params.startBefore,
			after: params.startAfter,
			on: params.startOn,
		},
	];
	return ranges.filter((range) => [range.before, range.after, range.on].some(Boolean));
}
