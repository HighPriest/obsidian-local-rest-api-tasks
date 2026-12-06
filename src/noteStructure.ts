const FRONTMATTER_DELIMITER = "---";
const CODE_FENCE = /^ {0,3}(`{3,}|~{3,})/;
const ATX_HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const TAB_WIDTH = 4;

interface Heading {
	index: number;
	level: number;
	text: string;
}

/**
 * Returns the line index a new line goes to: after the last line with content in the heading's
 * section, or in the whole note when no heading is given; null when the heading is missing.
 */
export function findInsertionIndex(lines: string[], heading: string | undefined): number | null {
	if (heading === undefined) return afterLastContent(lines, 0, lines.length);

	const wanted = heading
		.replace(/^\s*#+/, "")
		.trim()
		.toLowerCase();
	const headings = findHeadings(lines);
	const target = headings.find((candidate) => candidate.text.toLowerCase() === wanted);
	if (!target) return null;

	const next = headings.find(
		(candidate) => candidate.index > target.index && candidate.level <= target.level,
	);
	return afterLastContent(lines, target.index, next?.index ?? lines.length);
}

export function countNestedLines(lines: string[], index: number): number {
	const parentIndent = indentWidth(lines[index]);
	let nestedCount = 0;
	for (let next = index + 1; next < lines.length; next++) {
		if (lines[next].trim() === "") continue;
		if (indentWidth(lines[next]) <= parentIndent) break;
		nestedCount = next - index;
	}
	return nestedCount;
}

/** Removes the first line's indent from every line, so the block starts top-level. */
export function outdentLines(lines: string[]): string[] {
	const removedWidth = indentWidth(lines[0]);
	if (removedWidth === 0) return lines;
	return lines.map((line) => line.slice(indentLengthWithin(line, removedWidth)));
}

/** The number of leading tabs and spaces that fit within `maxWidth` columns. */
function indentLengthWithin(line: string, maxWidth: number): number {
	let width = 0;
	let length = 0;
	for (const character of line) {
		const nextWidth = nextIndentWidth(width, character);
		if (nextWidth === null || nextWidth > maxWidth) break;
		width = nextWidth;
		length += 1;
	}
	return length;
}

function afterLastContent(lines: string[], start: number, end: number): number {
	for (let index = end - 1; index >= start; index--) {
		if (lines[index].trim() !== "") return index + 1;
	}
	return start;
}

function findHeadings(lines: string[]): Heading[] {
	const headings: Heading[] = [];
	let openFence: string | null = null;
	for (let index = frontmatterEnd(lines); index < lines.length; index++) {
		const fence = CODE_FENCE.exec(lines[index])?.[1];
		if (openFence !== null) {
			const closesFence = fence?.[0] === openFence[0] && fence.length >= openFence.length;
			if (closesFence) openFence = null;
			continue;
		}
		if (fence) {
			openFence = fence;
			continue;
		}

		const heading = ATX_HEADING.exec(lines[index]);
		if (heading) {
			headings.push({ index, level: heading[1].length, text: (heading[2] ?? "").trim() });
		}
	}
	return headings;
}

function frontmatterEnd(lines: string[]): number {
	if (lines[0] !== FRONTMATTER_DELIMITER) return 0;
	const closing = lines.indexOf(FRONTMATTER_DELIMITER, 1);
	return closing === -1 ? 0 : closing + 1;
}

function indentWidth(line: string): number {
	let width = 0;
	for (const character of line) {
		const nextWidth = nextIndentWidth(width, character);
		if (nextWidth === null) break;
		width = nextWidth;
	}
	return width;
}

function nextIndentWidth(width: number, character: string): number | null {
	if (character === " ") return width + 1;
	if (character === "\t") return width + TAB_WIDTH - (width % TAB_WIDTH);
	return null;
}
