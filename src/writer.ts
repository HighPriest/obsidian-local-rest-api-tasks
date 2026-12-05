import { staleTaskIdError } from "./taskApiError";
import { hashLine, type TaskLocation } from "./taskId";

interface FileLine {
	content: string;
	lineBreak: string;
}

export function locateTaskLine(fileText: string, location: TaskLocation): number {
	const lines = splitLines(fileText);
	const statedIndex = location.line - 1;
	const statedLine = lines[statedIndex];
	if (statedLine && hashLine(statedLine.content) === location.lineHash) return statedIndex;

	const matchingIndexes = lines.flatMap((line, index) =>
		hashLine(line.content) === location.lineHash ? [index] : [],
	);
	if (matchingIndexes.length === 1) return matchingIndexes[0];
	throw staleTaskIdError(location);
}

export function readLine(fileText: string, index: number): string {
	return splitLines(fileText)[index].content;
}

export function replaceLine(fileText: string, index: number, replacementLines: string[]): string {
	const lines = splitLines(fileText);
	const replacedLineBreak = lines[index].lineBreak;
	const innerLineBreak = replacedLineBreak || firstLineBreak(lines);
	const replacement = replacementLines.map((content, offset) => ({
		content,
		lineBreak: offset === replacementLines.length - 1 ? replacedLineBreak : innerLineBreak,
	}));

	lines.splice(index, 1, ...replacement);
	const removedLastLine = replacement.length === 0 && index === lines.length && index > 0;
	if (removedLastLine) lines[index - 1].lineBreak = "";
	return lines.map((line) => line.content + line.lineBreak).join("");
}

function splitLines(fileText: string): FileLine[] {
	const parts = fileText.split("\n");
	return parts.map((part, index) => {
		if (index === parts.length - 1) return { content: part, lineBreak: "" };
		return part.endsWith("\r")
			? { content: part.slice(0, -1), lineBreak: "\r\n" }
			: { content: part, lineBreak: "\n" };
	});
}

function firstLineBreak(lines: FileLine[]): string {
	return lines.find((line) => line.lineBreak !== "")?.lineBreak ?? "\n";
}
