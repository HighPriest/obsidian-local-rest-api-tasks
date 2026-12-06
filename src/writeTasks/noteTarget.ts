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

/** Takes parsed input, which has a path or a dailyNote; a daily note defaults to its heading. */
export function resolveNoteTarget(context: ExtensionContext, input: NoteTargetInput): NoteTarget {
	if (input.dailyNote === undefined) return { path: input.path ?? "", heading: input.heading };
	return {
		path: dailyNotePath(context.app, input.dailyNote),
		heading: input.heading ?? context.settings().dailyNoteHeading,
	};
}

/** Inserts the lines under the target's heading, before its first subheading; the result is their index. */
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
