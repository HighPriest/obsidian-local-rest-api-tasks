import type { LocalRestApiPublicApi } from "obsidian-local-rest-api";
import { z } from "zod";

import { batchInputSchema, MAX_BATCH_OPERATIONS } from "../batchInput";
import type { ExtensionContext } from "../context";
import { createTaskInputSchema, moveTaskInputSchema, updateTaskInputSchema } from "../taskInput";
import { createTask, deleteTask, moveTask, runBatch, toggleTask, updateTask } from "../writeTasks";
import { runTool, TASK_ID_DESCRIPTION, taskIdArgument, toQueryParams } from "./toolParts";

export const CREATE_TASK_TOOL = "task_create";
export const UPDATE_TASK_TOOL = "task_update";
export const TOGGLE_TASK_TOOL = "task_toggle";
export const MOVE_TASK_TOOL = "task_move";
export const DELETE_TASK_TOOL = "task_delete";
export const BATCH_TASKS_TOOL = "task_batch";

// MCP clients assume a tool that is not read-only is destructive unless it says otherwise.
const WRITE = {
	readOnlyHint: false,
	destructiveHint: false,
	idempotentHint: false,
	openWorldHint: false,
};
const DESTRUCTIVE = {
	readOnlyHint: false,
	destructiveHint: true,
	idempotentHint: false,
	openWorldHint: false,
};

const WRITE_RESULT_DESCRIPTION =
	"Returns `written`, the new lines with their fresh ids, and `tasks`, their full JSON.";

export function registerWriteTools(api: LocalRestApiPublicApi, context: ExtensionContext): void {
	api.addMcpTool({
		name: CREATE_TASK_TOOL,
		title: "Create task",
		description:
			"Add a task line to a note, given by `path` or by the date of its daily " +
			'note. It goes under `heading` (default "Tasks" in daily notes) or at ' +
			`the end of the note; notes are never created. ${WRITE_RESULT_DESCRIPTION}`,
		inputSchema: createTaskInputSchema.shape,
		annotations: WRITE,
		callback: (args) => runTool(() => createTask(context, args)),
	});

	api.addMcpTool({
		name: UPDATE_TASK_TOOL,
		title: "Update task",
		description:
			"Change fields of a task; fields left out stay as they are and null " +
			"removes one. A done status completes the task through the Tasks toggle, " +
			"so done date and recurrence apply. " +
			`${WRITE_RESULT_DESCRIPTION} ${TASK_ID_DESCRIPTION}`,
		inputSchema: { id: taskIdArgument, ...updateTaskInputSchema.shape },
		annotations: WRITE,
		callback: ({ id, ...changes }) =>
			runTool(() => updateTask(context, taskIdArgument.parse(id), changes)),
	});

	api.addMcpTool({
		name: TOGGLE_TASK_TOOL,
		title: "Toggle task",
		description:
			"Toggle a task as clicking its checkbox does: done date, recurrence and " +
			"on-completion rules apply, so a recurring task gives two lines and a " +
			"🏁 delete task none. " +
			`${WRITE_RESULT_DESCRIPTION} ${TASK_ID_DESCRIPTION}`,
		inputSchema: { id: taskIdArgument },
		annotations: WRITE,
		callback: (args) => runTool(() => toggleTask(context, taskIdArgument.parse(args.id))),
	});

	api.addMcpTool({
		name: MOVE_TASK_TOOL,
		title: "Move task",
		description:
			"Move a task, with the lines nested under it, to a note given by `path` or by " +
			'the date of its daily note, under `heading` (default "Tasks" in daily notes) or ' +
			"at the end of the note. The lines are re-indented to start top-level and are " +
			`otherwise kept as they are. ${WRITE_RESULT_DESCRIPTION} ${TASK_ID_DESCRIPTION}`,
		inputSchema: { id: taskIdArgument, ...moveTaskInputSchema.shape },
		annotations: WRITE,
		callback: ({ id, ...destination }) =>
			runTool(() => moveTask(context, taskIdArgument.parse(id), destination)),
	});

	api.addMcpTool({
		name: DELETE_TASK_TOOL,
		title: "Delete task",
		description:
			"Delete a task's line and return the deleted lines. It fails when lines " +
			"are nested under the task, unless cascade is true, which deletes them " +
			`too. ${TASK_ID_DESCRIPTION}`,
		inputSchema: {
			id: taskIdArgument,
			cascade: z
				.boolean()
				.optional()
				.describe("Also delete the lines nested under the task."),
		},
		annotations: DESTRUCTIVE,
		callback: ({ id, cascade }) =>
			runTool(() =>
				deleteTask(context, taskIdArgument.parse(id), toQueryParams({ cascade })),
			),
	});

	api.addMcpTool({
		name: BATCH_TASKS_TOOL,
		title: "Run task operations in a batch",
		description:
			`Run up to ${MAX_BATCH_OPERATIONS} create, update, toggle, move and delete ` +
			"operations in order, in one call; not a transaction. An operation may name a task " +
			"by an id from before the batch even if an earlier operation shifted its line, but " +
			"not a line an earlier operation rewrote. Answers one result per operation: ok " +
			"with written and tasks (or deleted), ok: false with error, or skipped after a " +
			"failure while stopOnError is true. An invalid operation fails the whole call " +
			`and runs none. ${TASK_ID_DESCRIPTION}`,
		inputSchema: batchInputSchema.shape,
		annotations: DESTRUCTIVE,
		callback: (args) => runTool(() => runBatch(context, args)),
	});
}
