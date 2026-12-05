export interface TaskLocation {
	path: string;
	line: number;
	lineHash: string;
}

export type TaskKey =
	{ kind: "location"; location: TaskLocation } | { kind: "tasksId"; tasksId: string };

const ID_SEPARATOR = ":";
const TASKS_ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const LINE_PATTERN = /^[1-9]\d*$/;
const LINE_HASH_PATTERN = /^[0-9a-f]{8}$/;
const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

export function encodeTaskId(path: string, line: number, lineText: string): string {
	return [encodeBase64Url(path), line, hashLine(lineText)].join(ID_SEPARATOR);
}

export function parseTaskKey(key: string): TaskKey | null {
	if (TASKS_ID_PATTERN.test(key)) return { kind: "tasksId", tasksId: key };

	const parts = key.split(ID_SEPARATOR);
	if (parts.length !== 3) return null;
	const [encodedPath, lineNumberText, lineHash] = parts;
	if (!LINE_PATTERN.test(lineNumberText) || !LINE_HASH_PATTERN.test(lineHash)) return null;

	const path = decodeBase64Url(encodedPath);
	if (path === null) return null;
	return { kind: "location", location: { path, line: Number(lineNumberText), lineHash } };
}

export function hashLine(lineText: string): string {
	// The Tasks plugin splits notes on "\n" alone, so lines of CRLF notes keep their "\r".
	const content = lineText.endsWith("\r") ? lineText.slice(0, -1) : lineText;
	let hash = FNV_OFFSET_BASIS;
	for (const byte of new TextEncoder().encode(content)) {
		hash = Math.imul(hash ^ byte, FNV_PRIME) >>> 0;
	}
	return hash.toString(16).padStart(8, "0");
}

function encodeBase64Url(text: string): string {
	const binary = Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte));
	return btoa(binary.join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeBase64Url(encoded: string): string | null {
	try {
		const binary = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
		const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
		return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
	} catch {
		return null;
	}
}
