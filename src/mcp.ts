import type { LocalRestApiPublicApi, McpToolResult } from "obsidian-local-rest-api";
import { z } from "zod";

import type { ExtensionContext } from "./context";
import { getTask, listStatuses, listTasks } from "./readTasks";
import { asTaskApiError } from "./taskApiError";
import { TASK_PRIORITIES } from "./taskDto";
import { FILTER_DATE_FIELDS } from "./taskQuery";

export const LIST_TASKS_TOOL = "tasks_list";
export const GET_TASK_TOOL = "tasks_get";
export const LIST_STATUSES_TOOL = "tasks_statuses";

const READ_ONLY = { readOnlyHint: true, idempotentHint: true, openWorldHint: false };

const TASK_ID_DESCRIPTION =
	"Task ids look like `<base64url path>:<1-based line>:<8 hex hash>` and go stale when the " +
	"task's line is edited; list or get the task again for a fresh id.";

const optionalDate = (meaning: string) =>
	z.string().optional().describe(`${meaning}, as YYYY-MM-DD.`);

const listTasksInputSchema = {
	status: z
		.array(z.string())
		.optional()
		.describe(
			"Status types (todo, in_progress, done, cancelled), names or symbols; any matches.",
		),
	path: z.string().optional().describe('Vault path prefix, e.g. "Work/".'),
	tag: z.array(z.string()).optional().describe("Tags, with or without #; any matches."),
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
	respectGlobalQuery: z
		.boolean()
		.optional()
		.describe("Apply the Tasks global query's path exclusions (default true)."),
	sort: z
		.array(z.string())
		.optional()
		.describe('Sort keys: due, scheduled, start, priority, path; prefix "-" for descending.'),
	limit: z.number().int().optional().describe("Page size, 1-1000 (default 100)."),
	offset: z.number().int().optional().describe("Tasks to skip (default 0)."),
};

export function registerMcp(api: LocalRestApiPublicApi, context: ExtensionContext): void {
	api.addMcpTool({
		name: LIST_TASKS_TOOL,
		title: "List tasks",
		description:
			"List Obsidian Tasks across the vault with filters, sorting and paging. " +
			`Lines are 1-based. ${TASK_ID_DESCRIPTION}`,
		inputSchema: listTasksInputSchema,
		annotations: READ_ONLY,
		callback: (args) => runTool(() => listTasks(context, toQueryParams(args))),
	});

	api.addMcpTool({
		name: GET_TASK_TOOL,
		title: "Get task",
		description: `Get one task with its parent and child tasks. ${TASK_ID_DESCRIPTION}`,
		inputSchema: {
			id: z.string().describe("A task id from tasks_list, or a Tasks 🆔 value."),
		},
		annotations: READ_ONLY,
		callback: (args) => runTool(() => getTask(context, z.string().parse(args.id))),
	});

	api.addMcpTool({
		name: LIST_STATUSES_TOOL,
		title: "List task statuses",
		description: "List the task statuses configured in the Tasks plugin.",
		annotations: READ_ONLY,
		callback: () => runTool(() => listStatuses(context)),
	});
}

function toQueryParams(args: Record<string, unknown>): Record<string, string> {
	const params: Record<string, string> = {};
	for (const [name, value] of Object.entries(args)) {
		if (value === undefined) continue;
		params[name] = Array.isArray(value) ? value.join(",") : String(value);
	}
	return params;
}

async function runTool(produce: () => unknown): Promise<McpToolResult> {
	try {
		return { content: [{ type: "text", text: JSON.stringify(await produce()) }] };
	} catch (error) {
		const apiError = asTaskApiError(error);
		if (!apiError) throw error;
		return {
			isError: true,
			content: [{ type: "text", text: `${apiError.code}: ${apiError.message}` }],
		};
	}
}
