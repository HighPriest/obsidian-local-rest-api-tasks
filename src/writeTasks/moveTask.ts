import type { TFile } from "obsidian";

import type { ExtensionContext } from "../context";
import { countNestedLines, outdentLines } from "../noteStructure";
import {
	ensureTasksReady,
	getNoteFile,
	parseTaskKeyOrThrow,
	resolveTaskLocation,
} from "../resolveTask";
import { staleTaskIdError, TaskApiError, TaskErrorCode } from "../taskApiError";
import type { TaskLocation } from "../taskId";
import { parseMoveTaskInput } from "../taskInput";
import type { WrittenLine } from "../waitForCachedTasks";
import { locateTaskLine, readLines, replaceLines } from "../writer";
import { insertAtTarget, type NoteTarget, resolveNoteTarget } from "./noteTarget";
import {
	finishTaskWrite,
	type PendingTaskWrite,
	processNote,
	type TaskWriteResult,
	writtenLinesAt,
} from "./noteWrite";

/** A task line and the lines nested under it. */
interface TaskBlock {
	index: number;
	lines: string[];
}

interface MovedBlock {
	sourceLines: string[];
	written: WrittenLine[];
}

/** Moves the task with its nested lines, re-indented to start top-level, without re-serializing. */
export async function moveTask(
	context: ExtensionContext,
	key: string,
	body: unknown,
): Promise<TaskWriteResult> {
	return finishTaskWrite(context, await writeMoveTask(context, key, body));
}

export async function writeMoveTask(
	context: ExtensionContext,
	key: string,
	body: unknown,
): Promise<PendingTaskWrite> {
	const taskKey = parseTaskKeyOrThrow(key);
	const input = parseMoveTaskInput(body, context.today());
	ensureTasksReady(context.tasksSource);
	const location = resolveTaskLocation(context, taskKey);
	const target = resolveNoteTarget(context, input);
	const sourceFile = getNoteFile(context, location.path);
	const targetFile = getNoteFile(context, target.path);

	const sourceTaskLines = new Set(
		context.tasksSource
			.tasks()
			.filter((task) => task.taskLocation.path === location.path)
			.map((task) => task.originalMarkdown),
	);
	const { sourceLines, written } =
		target.path === location.path
			? await moveWithinNote(context, sourceFile, location, target)
			: await moveAcrossNotes(context, sourceFile, targetFile, location, target);
	const writtenTasks = written.filter((_, offset) => sourceTaskLines.has(sourceLines[offset]));
	return { path: target.path, written, writtenTasks };
}

function moveWithinNote(
	context: ExtensionContext,
	file: TFile,
	location: TaskLocation,
	target: NoteTarget,
): Promise<MovedBlock> {
	return processNote(context, file, (fileText) => {
		const block = readTaskBlock(fileText, location);
		const movedLines = outdentLines(block.lines);
		const withoutBlock = replaceLines(fileText, block.index, block.lines.length, []);
		const inserted = insertAtTarget(withoutBlock, target, movedLines);
		return {
			fileText: inserted.fileText,
			result: {
				sourceLines: block.lines,
				written: writtenLinesAt(target.path, inserted.result, movedLines),
			},
		};
	});
}

/** Inserts the copy first and removes the original second, so a failure never loses the task. */
async function moveAcrossNotes(
	context: ExtensionContext,
	sourceFile: TFile,
	targetFile: TFile,
	location: TaskLocation,
	target: NoteTarget,
): Promise<MovedBlock> {
	const block = readTaskBlock(await context.app.vault.read(sourceFile), location);
	const movedLines = outdentLines(block.lines);
	const insertedIndex = await processNote(context, targetFile, (fileText) =>
		insertAtTarget(fileText, target, movedLines),
	);

	try {
		await processNote(context, sourceFile, (fileText) => {
			const current = readTaskBlock(fileText, location);
			if (!haveSameLines(current.lines, block.lines)) throw staleTaskIdError(location);
			return {
				fileText: replaceLines(fileText, current.index, current.lines.length, []),
				result: undefined,
			};
		});
	} catch (removalError) {
		await removeCopy(context, targetFile, insertedIndex, movedLines).catch(() => {
			throw new TaskApiError(
				TaskErrorCode.MoveNotUndone,
				`The task was copied to ${target.path}:${insertedIndex + 1} but could not be ` +
					`removed from ${location.path}:${block.index + 1}, and the copy could not ` +
					"be taken back out. Both copies are in the vault; delete one.",
			);
		});
		throw removalError;
	}
	return {
		sourceLines: block.lines,
		written: writtenLinesAt(target.path, insertedIndex, movedLines),
	};
}

async function removeCopy(
	context: ExtensionContext,
	file: TFile,
	insertedIndex: number,
	copiedLines: string[],
): Promise<void> {
	await processNote(context, file, (fileText) => {
		const index = findLines(readLines(fileText), copiedLines, insertedIndex);
		if (index === null) throw new Error(`The copy in ${file.path} changed.`);
		return {
			fileText: replaceLines(fileText, index, copiedLines.length, []),
			result: undefined,
		};
	});
}

function readTaskBlock(fileText: string, location: TaskLocation): TaskBlock {
	const index = locateTaskLine(fileText, location);
	const lines = readLines(fileText);
	return { index, lines: lines.slice(index, index + 1 + countNestedLines(lines, index)) };
}

/** The index of `wanted` in `lines`: at `expectedIndex` if it is there, else its only match. */
function findLines(lines: string[], wanted: string[], expectedIndex: number): number | null {
	const isAt = (index: number) =>
		haveSameLines(lines.slice(index, index + wanted.length), wanted);
	if (isAt(expectedIndex)) return expectedIndex;
	const matches = lines.flatMap((_, index) => (isAt(index) ? [index] : []));
	return matches.length === 1 ? matches[0] : null;
}

function haveSameLines(first: string[], second: string[]): boolean {
	return first.length === second.length && first.every((line, index) => line === second[index]);
}
