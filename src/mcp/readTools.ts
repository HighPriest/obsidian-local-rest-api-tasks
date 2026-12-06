import type { LocalRestApiPublicApi } from "obsidian-local-rest-api";
import { z } from "zod";

import type { ExtensionContext } from "../context";
import { getTask, listStatuses, listTasks, summarizeTaskList } from "../readTasks";
import { DATE_EXPRESSION_FORMS } from "../inputValidation";
import { TASK_DATE_FIELDS, TASK_FIELDS, TASK_PRIORITIES } from "../taskDto";
import { DATE_RANGE_PARAMS, GROUP_BY_FIELDS, SORT_FIELDS } from "../taskQuery";
import { fitDetailToBudget, fitSelectionToBudget, fitSummaryToBudget } from "./fitToBudget";
import { runTool, TASK_ID_DESCRIPTION, taskIdArgument, toQueryParams } from "./toolParts";

export const LIST_TASKS_TOOL = "task_list";
export const SUMMARIZE_TASKS_TOOL = "task_summary";
export const GET_TASK_TOOL = "task_get";
export const LIST_STATUSES_TOOL = "task_status_list";

const DEFAULT_PAGE_SIZE = 25;

const READ_ONLY = {
	readOnlyHint: true,
	destructiveHint: false,
	idempotentHint: true,
	openWorldHint: false,
};

const dateRangeArguments = Object.fromEntries(
	DATE_RANGE_PARAMS.map(({ name, description }) => [
		name,
		z.string().optional().describe(`${description} As ${DATE_EXPRESSION_FORMS}.`),
	]),
);

const taskFilterArguments = {
	status: z
		.array(z.string())
		.optional()
		.describe(
			"Status types (todo, in_progress, done, cancelled), names or symbols; any matches.",
		),
	excludeStatus: z
		.array(z.string())
		.optional()
		.describe("Statuses to leave out, given as status is."),
	open: z
		.boolean()
		.optional()
		.describe("true: only tasks not done or cancelled; false: only done or cancelled tasks."),
	path: z
		.union([z.string(), z.array(z.string())])
		.optional()
		.describe('Vault path prefix, or several, e.g. ["Work/", "Home/"]; any matches.'),
	excludePath: z.array(z.string()).optional().describe("Vault path prefixes to leave out."),
	tag: z.array(z.string()).optional().describe("Tags, with or without #; any matches."),
	excludeTag: z
		.array(z.string())
		.optional()
		.describe("Tags to leave out, with the tags nested under them."),
	heading: z
		.array(z.string())
		.optional()
		.describe("Headings the task sits under, matched exactly but ignoring case; any matches."),
	recurring: z
		.boolean()
		.optional()
		.describe("true: only recurring tasks; false: only tasks without a recurrence."),
	blocked: z
		.boolean()
		.optional()
		.describe("true: only open tasks waiting on an open task; false: every other task."),
	blocking: z
		.boolean()
		.optional()
		.describe("true: only open tasks an open task waits on; false: every other task."),
	text: z.string().optional().describe("Case-insensitive text in the description."),
	priority: z.array(z.enum(TASK_PRIORITIES)).optional().describe("Priorities; any matches."),
	...dateRangeArguments,
	overdue: z.boolean().optional().describe("true: only open tasks due before today."),
	hasDate: z.array(z.enum(TASK_DATE_FIELDS)).optional().describe("Dates every task must have."),
	noDate: z.array(z.enum(TASK_DATE_FIELDS)).optional().describe("Dates no task may have."),
	respectGlobalQuery: z
		.boolean()
		.optional()
		.describe("Apply the Tasks global query's path exclusions (default true)."),
};

const listTasksInputSchema = {
	...taskFilterArguments,
	sort: z
		.array(z.string())
		.optional()
		.describe(`Sort keys: ${SORT_FIELDS.join(", ")}; prefix "-" for descending.`),
	fields: z
		.array(z.enum(TASK_FIELDS))
		.optional()
		.describe(
			'Task fields to return, e.g. ["description", "status", "dates"]; id is always ' +
				"returned. Without it, every field is.",
		),
	limit: z
		.number()
		.int()
		.optional()
		.describe(`Page size, 1-1000 (default ${DEFAULT_PAGE_SIZE}).`),
	offset: z.number().int().optional().describe("Tasks to skip (default 0)."),
};

const summarizeTasksInputSchema = {
	...taskFilterArguments,
	groupBy: z
		.enum(GROUP_BY_FIELDS)
		.optional()
		.describe(
			"Count the tasks per status, priority, path, folder, tag or heading; a task with " +
				"several tags counts under each.",
		),
};

export function registerReadTools(api: LocalRestApiPublicApi, context: ExtensionContext): void {
	api.addMcpTool({
		name: LIST_TASKS_TOOL,
		title: "List tasks",
		description:
			"List Obsidian Tasks across the vault with filters, sorting and paging. " +
			"For the next page, call again with offset set to nextOffset (null on the last " +
			"page) rather than raising limit; truncated: true means the page was cut to fit " +
			"one result. Ask for fewer fields to get more tasks per page. " +
			`Lines are 1-based. ${TASK_ID_DESCRIPTION}`,
		inputSchema: listTasksInputSchema,
		annotations: READ_ONLY,
		callback: (args) =>
			runTool(async () => {
				const params = toQueryParams({ ...args, limit: args.limit ?? DEFAULT_PAGE_SIZE });
				return fitSelectionToBudget(await listTasks(context, params));
			}),
	});

	api.addMcpTool({
		name: SUMMARIZE_TASKS_TOOL,
		title: "Summarize tasks",
		description:
			"Count the tasks matching task_list's filters: total, open, overdue and due today, " +
			"optionally grouped, largest group first. Cheaper than listing tasks to count them; " +
			"truncated: true means the smallest groups were left out to fit one result.",
		inputSchema: summarizeTasksInputSchema,
		annotations: READ_ONLY,
		callback: (args) =>
			runTool(async () =>
				fitSummaryToBudget(await summarizeTaskList(context, toQueryParams(args))),
			),
	});

	api.addMcpTool({
		name: GET_TASK_TOOL,
		title: "Get task",
		description:
			"Get one task with its parent and child tasks, the tasks it waits on (blockedBy) " +
			"and those waiting on it (blocking); truncated: true means those lists were cut to " +
			`fit one result. ${TASK_ID_DESCRIPTION}`,
		inputSchema: { id: taskIdArgument },
		annotations: READ_ONLY,
		callback: (args) =>
			runTool(() => fitDetailToBudget(getTask(context, taskIdArgument.parse(args.id)))),
	});

	api.addMcpTool({
		name: LIST_STATUSES_TOOL,
		title: "List task statuses",
		description: "List the task statuses configured in the Tasks plugin.",
		annotations: READ_ONLY,
		callback: () => runTool(() => listStatuses(context)),
	});
}
