import type { ExtensionContext } from "../context";
import { dailyNotePath } from "../dailyNotes";
import { findInsertionIndex } from "../noteStructure";
import { TaskApiError, TaskErrorCode } from "../taskApiError";
import type { NoteTargetInput } from "../taskInput";
import { insertLines, readLines } from "../writer";
import type { NoteEdit } from "./noteWrite";

export interface NoteTarget {
	path: string;
	heading: string | undefined;
}

/** A daily note without a heading defaults to the daily note heading of the settings. */
export function resolveNoteTarget(context: ExtensionContext, input: NoteTargetInput): NoteTarget {
	if (input.path !== undefined && input.dailyNote !== undefined) {
		throw new TaskApiError(
			TaskErrorCode.InvalidBody,
			"Give either path or dailyNote, not both.",
		);
	}
	if (input.dailyNote !== undefined) {
		return {
			path: dailyNotePath(context.app, input.dailyNote),
			heading: input.heading ?? context.settings().dailyNoteHeading,
		};
	}
	if (input.path !== undefined) return { path: input.path, heading: input.heading };
	throw new TaskApiError(TaskErrorCode.InvalidBody, "Give the note as path or dailyNote.");
}

/** Inserts the lines at the end of the target's heading section; the result is their index. */
export function insertAtTarget(
	fileText: string,
	target: NoteTarget,
	newLines: string[],
): NoteEdit<number> {
	const index = findInsertionIndex(readLines(fileText), target.heading);
	if (index === null) {
		throw new TaskApiError(
			TaskErrorCode.HeadingNotFound,
			`The note "${target.path}" has no heading "${target.heading}".`,
		);
	}
	return { fileText: insertLines(fileText, index, newLines), result: index };
}
