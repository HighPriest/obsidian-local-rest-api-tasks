import type { LocalRestApiPublicApi } from "obsidian-local-rest-api";
import { z } from "zod";

import type { ExtensionContext } from "../context";
import { getTask, listStatuses, listTasks } from "../readTasks";
import { TASK_FIELDS, TASK_PRIORITIES } from "../taskDto";
import { FILTER_DATE_FIELDS } from "../taskQuery";
import { fitDetailToBudget, fitSelectionToBudget } from "./fitToBudget";
import { runTool, TASK_ID_DESCRIPTION, taskIdArgument, toQueryParams } from "./toolParts";

export const LIST_TASKS_TOOL = "task_list";
export const GET_TASK_TOOL = "task_get";
export const LIST_STATUSES_TOOL = "task_status_list";

const DEFAULT_PAGE_SIZE = 25;

const READ_ONLY = {
	readOnlyHint: true,
	destructiveHint: false,
	idempotentHint: true,
	openWorldHint: false,
};

const optionalDate = (meaning: string) =>
	z.string().optional().describe(`${meaning}, as YYYY-MM-DD.`);

const listTasksInputSchema = {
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
	text: z.string().optional().describe("Case-insensitive text in the description."),
	priority: z.array(z.enum(TASK_PRIORITIES)).optional().describe("Priorities; any matches."),
	dueBefore: optionalDate("Due strictly before this date"),
	dueAfter: optionalDate("Due strictly after this date"),
	dueOn: optionalDate("Due on this date"),
	scheduledBefore: optionalDate("Scheduled strictly before this date"),
	scheduledAfter: optionalDate("Scheduled strictly after this date"),
	scheduledOn: optionalDate("Scheduled on this date"),
	startBefore: optionalDate("Starting strictly before this date"),
	startAfter: optionalDate("Starting strictly after this date"),
	startOn: optionalDate("Starting on this date"),
	overdue: z.boolean().optional().describe("true: only open tasks due before today."),
	hasDate: z.array(z.enum(FILTER_DATE_FIELDS)).optional().describe("Dates every task must have."),
	noDate: z.array(z.enum(FILTER_DATE_FIELDS)).optional().describe("Dates no task may have."),
	respectGlobalQuery: z
		.boolean()
		.optional()
		.describe("Apply the Tasks global query's path exclusions (default true)."),
	sort: z
		.array(z.string())
		.optional()
		.describe('Sort keys: due, scheduled, start, priority, path; prefix "-" for descending.'),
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
		name: GET_TASK_TOOL,
		title: "Get task",
		description:
			"Get one task with its parent and child tasks; truncated: true means child tasks " +
			`were cut to fit one result. ${TASK_ID_DESCRIPTION}`,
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
