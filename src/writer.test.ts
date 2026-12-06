import { TaskApiError } from "./taskApiError";
import { hashLine, type TaskLocation } from "./taskId";
import { insertLines, locateTaskLine, readLine, readLines, replaceLines } from "./writer";

function locationOf(line: number, lineText: string): TaskLocation {
	return { path: "Inbox.md", line, lineHash: hashLine(lineText) };
}

describe("locateTaskLine", () => {
	const note = ["# Inbox", "- [ ] Buy milk", "- [ ] Call mum"].join("\n");

	test("finds the task at the line its id names", () => {
		expect(locateTaskLine(note, locationOf(2, "- [ ] Buy milk"))).toBe(1);
	});

	test("finds a task that moved, by its unchanged text", () => {
		const moved = ["# Inbox", "", "- [ ] Call mum", "- [ ] Buy milk"].join("\n");

		expect(locateTaskLine(moved, locationOf(2, "- [ ] Buy milk"))).toBe(3);
	});

	test("finds a task in a CRLF note", () => {
		expect(locateTaskLine(note.replace(/\n/g, "\r\n"), locationOf(2, "- [ ] Buy milk"))).toBe(
			1,
		);
	});

	test.each([
		["was deleted", ["# Inbox", "- [ ] Call mum"].join("\n")],
		["was edited", ["# Inbox", "- [x] Buy milk", "- [ ] Call mum"].join("\n")],
		[
			"moved and now has a duplicate",
			["- [ ] Buy milk", "- [ ] Call mum", "- [ ] Buy milk"].join("\n"),
		],
	])("answers 409 stale_task_id when the task %s", (_description, fileText) => {
		const locate = () => locateTaskLine(fileText, locationOf(2, "- [ ] Buy milk"));

		expect(locate).toThrow(TaskApiError);
		expect(locate).toThrow(expect.objectContaining({ status: 409, code: "stale_task_id" }));
	});
});

describe("readLine", () => {
	test("returns the line without its line break", () => {
		expect(readLine("a\r\nb\r\n", 0)).toBe("a");
	});
});

describe("readLines", () => {
	test("returns every line without its line break", () => {
		expect(readLines("a\r\nb\nc")).toEqual(["a", "b", "c"]);
	});
});

describe("replaceLines", () => {
	test("replaces one line in an LF note", () => {
		expect(replaceLines("a\nb\nc\n", 1, 1, ["B"])).toBe("a\nB\nc\n");
	});

	test("keeps CRLF line breaks, including for inserted lines", () => {
		expect(replaceLines("a\r\nb\r\nc", 1, 1, ["B1", "B2"])).toBe("a\r\nB1\r\nB2\r\nc");
	});

	test("keeps a CRLF note's breaks when the replaced line is the last one", () => {
		expect(replaceLines("a\r\nb", 1, 1, ["B1", "B2"])).toBe("a\r\nB1\r\nB2");
	});

	test("leaves other lines' breaks alone in a note with mixed breaks", () => {
		expect(replaceLines("a\r\nb\nc\r\n", 1, 1, ["B"])).toBe("a\r\nB\nc\r\n");
	});

	test("removes the line when there is no replacement", () => {
		expect(replaceLines("a\nb\nc\n", 1, 1, [])).toBe("a\nc\n");
	});

	test("removes several lines", () => {
		expect(replaceLines("a\nb\nc\nd\n", 1, 2, [])).toBe("a\nd\n");
	});

	test("removes the last lines without leaving a dangling break", () => {
		expect(replaceLines("a\nb\nc", 1, 2, [])).toBe("a");
	});
});

describe("insertLines", () => {
	test("inserts before the line at the index", () => {
		expect(insertLines("a\nc\n", 1, ["b"])).toBe("a\nb\nc\n");
	});

	test("uses the note's CRLF line breaks", () => {
		expect(insertLines("a\r\nc\r\n", 1, ["b"])).toBe("a\r\nb\r\nc\r\n");
	});

	test("appends after a last line that has no line break", () => {
		expect(insertLines("a\r\nb", 2, ["c"])).toBe("a\r\nb\r\nc");
	});

	test("writes into an empty note", () => {
		expect(insertLines("", 0, ["a"])).toBe("a\n");
	});
});
