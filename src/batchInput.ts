import { z } from "zod";

import { parseOrThrow } from "./inputValidation";
import { parseTaskKeyOrThrow } from "./resolveTask";
import { asTaskApiError, TaskApiError, TaskErrorCode } from "./taskApiError";
import {
	createTaskInputSchema,
	moveTaskInputSchema,
	parseCreateTaskInput,
	parseMoveTaskInput,
	parseUpdateTaskInput,
	updateTaskInputSchema,
} from "./taskInput";

export const MAX_BATCH_OPERATIONS = 100;

const taskId = z.string().describe("A task id, or a Tasks 🆔 value.");

const batchOperationSchema = z.discriminatedUnion("op", [
	createTaskInputSchema.extend({ op: z.literal("create") }),
	updateTaskInputSchema.extend({ op: z.literal("update"), id: taskId }),
	z.object({ op: z.literal("toggle"), id: taskId }).strict(),
	moveTaskInputSchema.extend({ op: z.literal("move"), id: taskId }),
	z
		.object({
			op: z.literal("delete"),
			id: taskId,
			cascade: z
				.boolean()
				.optional()
				.describe("Also delete the lines nested under the task."),
		})
		.strict(),
]);

export const batchInputSchema = z
	.object({
		operations: z
			.array(batchOperationSchema)
			.min(1)
			.max(MAX_BATCH_OPERATIONS)
			.describe(
				'Operations, each { op: "create" | "update" | "toggle" | "move" | "delete", ... } ' +
					"with the arguments of the single tool; run in order.",
			),
		stopOnError: z
			.boolean()
			.default(true)
			.describe("Skip the operations after the first that fails (default true)."),
	})
	.strict();

export type BatchOperation = z.output<typeof batchOperationSchema>;
export type BatchInput = z.output<typeof batchInputSchema>;

/** Checks every operation as its single route would, so an invalid batch runs nothing. */
export function parseBatchInput(body: unknown, today: string): BatchInput {
	const input = parseOrThrow(batchInputSchema, body, TaskErrorCode.InvalidBody);
	input.operations.forEach((operation, index) => {
		try {
			checkOperation(operation, today);
		} catch (error) {
			const apiError = asTaskApiError(error);
			if (!apiError) throw error;
			throw new TaskApiError(apiError.errorCode, `operations[${index}]: ${apiError.message}`);
		}
	});
	return input;
}

/** The arguments the operation's single route takes in its body. */
export function bodyOf(operation: BatchOperation): Record<string, unknown> {
	return Object.fromEntries(
		Object.entries(operation).filter(([name]) => name !== "op" && name !== "id"),
	);
}

function checkOperation(operation: BatchOperation, today: string): void {
	if (operation.op !== "create") parseTaskKeyOrThrow(operation.id);
	if (operation.op === "create") parseCreateTaskInput(bodyOf(operation), today);
	if (operation.op === "update") parseUpdateTaskInput(bodyOf(operation), today);
	if (operation.op === "move") parseMoveTaskInput(bodyOf(operation), today);
}
