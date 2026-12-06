import { z } from "zod";

import { booleanFlag, dateExpression, parseOrThrow } from "../inputValidation";
import { resolveDate } from "../relativeDate";
import { TaskErrorCode } from "../taskApiError";
import {
	TASK_DATE_FIELDS,
	TASK_FIELDS,
	TASK_PRIORITIES,
	type TaskDateField,
	type TaskField,
	type TaskPriority,
} from "../taskDto";
import {
	DATE_RANGE_PARAMS,
	type DateRangeParamName,
	RANGE_DATE_FIELDS,
	type RangeDateField,
} from "./dateRangeParams";
import { GROUP_BY_FIELDS, type GroupByField } from "./summarizeTasks";

export const SORT_FIELDS = [
	...TASK_DATE_FIELDS,
	"happens",
	"priority",
	"urgency",
	"status",
	"description",
	"path",
] as const;
type SortField = (typeof SORT_FIELDS)[number];

const MAX_LIMIT = 1000;
const DEFAULT_LIMIT = 100;

export interface DateRange {
	field: RangeDateField;
	before?: string;
	after?: string;
	on?: string;
}

export interface SortKey {
	field: SortField;
	descending: boolean;
}

export interface TaskFilter {
	statuses: string[];
	excludedStatuses: string[];
	open?: boolean;
	pathPrefixes: string[];
	excludedPathPrefixes: string[];
	tags: string[];
	excludedTags: string[];
	headings: string[];
	recurring?: boolean;
	blocked?: boolean;
	blocking?: boolean;
	text?: string;
	priorities: TaskPriority[];
	dateRanges: DateRange[];
	overdue?: boolean;
	requiredDates: TaskDateField[];
	absentDates: TaskDateField[];
	respectGlobalQuery: boolean;
}

export interface TaskQuery extends TaskFilter {
	sort: SortKey[];
	fields: TaskField[];
	limit: number;
	offset: number;
}

const commaSeparatedEntries = z.union([
	z.string().transform((list) => list.split(",")),
	z.array(z.string()),
]);

function commaList<Item extends z.ZodTypeAny>(item: Item) {
	return commaSeparatedEntries
		.transform((entries) => entries.filter((entry) => entry !== ""))
		.pipe(z.array(item));
}

const trimmedCommaList = commaSeparatedEntries
	.transform((entries) => entries.map((entry) => entry.trim()))
	.pipe(z.array(z.string().min(1)));

const wholeValueList = z
	.union([z.string().transform((value) => [value]), z.array(z.string())])
	.pipe(z.array(z.string().min(1)));

const sortKey = z
	.string()
	.transform((key) => ({ field: key.replace(/^-/, ""), descending: key.startsWith("-") }))
	.pipe(z.object({ field: z.enum(SORT_FIELDS), descending: z.boolean() }));

const taskFieldList = commaList(z.enum(TASK_FIELDS));

const dateRangeShape = Object.fromEntries(
	DATE_RANGE_PARAMS.map(({ name }) => [name, dateExpression.optional()]),
) as Record<DateRangeParamName, z.ZodOptional<typeof dateExpression>>;

const taskFilterParamsShape = {
	status: commaList(z.string()).optional(),
	excludeStatus: commaList(z.string()).optional(),
	open: booleanFlag.optional(),
	path: wholeValueList.optional(),
	excludePath: wholeValueList.optional(),
	tag: trimmedCommaList.optional(),
	excludeTag: trimmedCommaList.optional(),
	heading: wholeValueList.optional(),
	recurring: booleanFlag.optional(),
	blocked: booleanFlag.optional(),
	blocking: booleanFlag.optional(),
	text: z.string().min(1).optional(),
	priority: commaList(z.enum(TASK_PRIORITIES)).optional(),
	...dateRangeShape,
	overdue: booleanFlag.optional(),
	hasDate: commaList(z.enum(TASK_DATE_FIELDS)).optional(),
	noDate: commaList(z.enum(TASK_DATE_FIELDS)).optional(),
	respectGlobalQuery: booleanFlag.default("true"),
};

export const taskQueryParamsSchema = z
	.object({
		...taskFilterParamsShape,
		sort: commaList(sortKey).optional(),
		fields: taskFieldList.optional(),
		limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
		offset: z.coerce.number().int().min(0).default(0),
	})
	.strict();

export const taskSummaryParamsSchema = z
	.object({ ...taskFilterParamsShape, groupBy: z.enum(GROUP_BY_FIELDS).optional() })
	.strict();

type TaskFilterParams = z.output<z.ZodObject<typeof taskFilterParamsShape>>;

function rejectConflictingDates(params: TaskFilterParams, context: z.RefinementCtx): void {
	const conflicting = params.noDate?.filter((field) => params.hasDate?.includes(field)) ?? [];
	if (conflicting.length === 0) return;
	context.addIssue({
		code: "custom",
		path: ["noDate"],
		message: `rules out ${conflicting.join(", ")}, which hasDate requires`,
	});
}

export const noteTasksParamsSchema = z.object({ fields: taskFieldList.optional() });

export function parseTaskQuery(params: unknown, today: string): TaskQuery {
	const parsed = parseOrThrow(
		taskQueryParamsSchema.superRefine(rejectConflictingDates),
		params,
		TaskErrorCode.InvalidQuery,
	);
	return {
		...toTaskFilter(parsed, today),
		sort: parsed.sort ?? [],
		fields: parsed.fields ?? [],
		limit: parsed.limit,
		offset: parsed.offset,
	};
}

export function parseTaskSummaryQuery(
	params: unknown,
	today: string,
): { filter: TaskFilter; groupBy?: GroupByField } {
	const parsed = parseOrThrow(
		taskSummaryParamsSchema.superRefine(rejectConflictingDates),
		params,
		TaskErrorCode.InvalidQuery,
	);
	return { filter: toTaskFilter(parsed, today), groupBy: parsed.groupBy };
}

export function parseNoteTasksFields(params: unknown): TaskField[] {
	return parseOrThrow(noteTasksParamsSchema, params, TaskErrorCode.InvalidQuery).fields ?? [];
}

function toTaskFilter(params: TaskFilterParams, today: string): TaskFilter {
	return {
		statuses: params.status ?? [],
		excludedStatuses: params.excludeStatus ?? [],
		open: params.open,
		pathPrefixes: params.path ?? [],
		excludedPathPrefixes: params.excludePath ?? [],
		tags: params.tag ?? [],
		excludedTags: params.excludeTag ?? [],
		headings: params.heading ?? [],
		recurring: params.recurring,
		blocked: params.blocked,
		blocking: params.blocking,
		text: params.text,
		priorities: params.priority ?? [],
		dateRanges: toDateRanges(params, today),
		overdue: params.overdue,
		requiredDates: params.hasDate ?? [],
		absentDates: params.noDate ?? [],
		respectGlobalQuery: params.respectGlobalQuery,
	};
}

function toDateRanges(params: TaskFilterParams, today: string): DateRange[] {
	const resolve = (date: string | undefined) => date && resolveDate(date, today);
	return RANGE_DATE_FIELDS.map((field) => ({
		field,
		before: resolve(params[`${field}Before`]),
		after: resolve(params[`${field}After`]),
		on: resolve(params[`${field}On`]),
	})).filter((range) => [range.before, range.after, range.on].some(Boolean));
}
