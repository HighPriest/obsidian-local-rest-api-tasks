import { type BatchOperation, bodyOf, parseBatchInput } from "../batchInput";
import type { ExtensionContext } from "../context";
import { ensureTasksReady, getNoteFile } from "../resolveTask";
import { asTaskApiError, TaskErrorCode } from "../taskApiError";
import { encodeTaskId, hashLine } from "../taskId";
import type { WrittenLine } from "../waitForCachedTasks";
import { findHashedLine, readLines } from "../writer";
import { writeCreateTask } from "./createTask";
import { deleteTask, type TaskDeleteResult } from "./deleteTask";
import { writeMoveTask } from "./moveTask";
import { finishTaskWrite, type PendingTaskWrite, type TaskWriteResult } from "./noteWrite";
import { writeToggleTask } from "./toggleTask";
import { writeUpdateTask } from "./updateTask";

export type BatchOperationResult =
	| ({ index: number; ok: true } & (TaskWriteResult | TaskDeleteResult))
	| { index: number; ok: false; error: { message: string; errorCode: number } }
	| { index: number; skipped: true };

export interface BatchResult {
	results: BatchOperationResult[];
}

interface PendingResult {
	index: number;
	pending: PendingTaskWrite;
}

/** Runs the operations in order and waits for the Tasks cache once, for all of them, at the end. */
export async function runBatch(context: ExtensionContext, body: unknown): Promise<BatchResult> {
	const { operations, stopOnError } = parseBatchInput(body, context.today());
	ensureTasksReady(context.tasksSource);

	const results: BatchOperationResult[] = [];
	const pendingResults: PendingResult[] = [];
	let failed = false;
	for (const [index, operation] of operations.entries()) {
		if (failed && stopOnError) {
			results[index] = { index, skipped: true };
			continue;
		}
		try {
			const outcome = await runOperation(context, operation);
			if ("deleted" in outcome) results[index] = { index, ok: true, ...outcome };
			else pendingResults.push({ index, pending: outcome });
		} catch (error) {
			results[index] = { index, ok: false, error: toOperationError(error) };
			failed = true;
		}
	}

	const finished = await finishWrites(
		context,
		pendingResults.map(({ pending }) => pending),
	);
	pendingResults.forEach(({ index }, position) => {
		results[index] = { index, ok: true, ...finished[position] };
	});
	return { results };
}

function runOperation(
	context: ExtensionContext,
	operation: BatchOperation,
): Promise<PendingTaskWrite | TaskDeleteResult> {
	switch (operation.op) {
		case "create":
			return writeCreateTask(context, bodyOf(operation));
		case "update":
			return writeUpdateTask(context, operation.id, bodyOf(operation));
		case "toggle":
			return writeToggleTask(context, operation.id);
		case "move":
			return writeMoveTask(context, operation.id, bodyOf(operation));
		case "delete":
			return deleteTask(context, operation.id, {
				cascade: String(operation.cascade ?? false),
			});
	}
}

function toOperationError(error: unknown): { message: string; errorCode: number } {
	const apiError = asTaskApiError(error);
	if (apiError) return { message: apiError.message, errorCode: apiError.errorCode };
	const message = error instanceof Error ? error.message : String(error);
	return { message, errorCode: TaskErrorCode.OperationFailed };
}

/** Later operations can shift earlier ones' lines, so each line is found again in its final note. */
async function finishWrites(
	context: ExtensionContext,
	pendingWrites: PendingTaskWrite[],
): Promise<TaskWriteResult[]> {
	const finalTexts = new Map<string, Promise<string>>();
	const readFinalText = (path: string) => {
		const text = finalTexts.get(path) ?? context.app.vault.read(getNoteFile(context, path));
		finalTexts.set(path, text);
		return text;
	};
	return Promise.all(
		pendingWrites.map(async (pending) => {
			const finalLines = readLines(await readFinalText(pending.path));
			return finishTaskWrite(context, relocate(pending, finalLines));
		}),
	);
}

/** A line a later operation changed keeps the id it was written with, and is not waited for. */
function relocate(pending: PendingTaskWrite, finalLines: string[]): PendingTaskWrite {
	const relocated = new Map(
		pending.written.map((line) => [line, relocateLine(pending.path, line, finalLines)]),
	);
	return {
		path: pending.path,
		written: pending.written.map((line) => relocated.get(line) ?? line),
		writtenTasks: pending.writtenTasks.flatMap((line) => relocated.get(line) ?? []),
	};
}

function relocateLine(path: string, line: WrittenLine, finalLines: string[]): WrittenLine | null {
	const index = findHashedLine(finalLines, line.line - 1, hashLine(line.raw));
	if (index === null) return null;
	return { id: encodeTaskId(path, index + 1, line.raw), line: index + 1, raw: line.raw };
}
