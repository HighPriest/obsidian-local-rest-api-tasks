import type { TFile } from "obsidian";

import type { ExtensionContext } from "../context";
import type { TaskDto } from "../taskDto";
import { encodeTaskId } from "../taskId";
import { waitForCachedTasks, type WrittenLine } from "../waitForCachedTasks";

export interface TaskWriteResult {
	written: WrittenLine[];
	tasks: TaskDto[];
}

export interface NoteEdit<Result> {
	fileText: string;
	result: Result;
}

/** Applies `edit` inside `vault.process`; an edit that throws leaves the note as it was. */
export async function processNote<Result>(
	context: ExtensionContext,
	file: TFile,
	edit: (fileText: string) => NoteEdit<Result>,
): Promise<Result> {
	const outcome: { edit?: NoteEdit<Result> } = {};
	await context.app.vault.process(file, (fileText) => {
		outcome.edit = edit(fileText);
		return outcome.edit.fileText;
	});
	if (!outcome.edit) throw new Error(`vault.process did not run the edit of ${file.path}.`);
	return outcome.edit.result;
}

export function writtenLinesAt(path: string, index: number, rawLines: string[]): WrittenLine[] {
	return rawLines.map((raw, offset) => {
		const line = index + 1 + offset;
		return { id: encodeTaskId(path, line, raw), line, raw };
	});
}

export async function finishTaskWrite(
	context: ExtensionContext,
	path: string,
	written: WrittenLine[],
): Promise<TaskWriteResult> {
	return { written, tasks: await waitForCachedTasks(context.tasksSource, path, written) };
}

/** Toggles the line with Tasks' own command; the result has 0, 1 or 2 lines. */
export function toggleLine(context: ExtensionContext, lineText: string, path: string): string[] {
	const toggled = context.tasksSource.toggle(lineText, path);
	return toggled === "" ? [] : toggled.split("\n");
}
