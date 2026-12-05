import { encodeTaskId, hashLine, parseTaskKey } from "./taskId";

describe("encodeTaskId and parseTaskKey", () => {
	test.each([
		"Inbox.md",
		"Journal/2026-12-05.md",
		"Projekty/Zażółć gęślą jaźń.md",
		"Folder with spaces/Note: with colon?.md",
	])("round-trips the location of a task in %s", (path) => {
		const id = encodeTaskId(path, 12, "- [ ] Buy milk");

		expect(parseTaskKey(id)).toEqual({
			kind: "location",
			location: { path, line: 12, lineHash: hashLine("- [ ] Buy milk") },
		});
	});

	test("produces an id that is safe in a URL path segment", () => {
		const id = encodeTaskId("Projekty/Zażółć gęślą jaźń.md", 3, "- [ ] x");

		expect(id).toMatch(/^[A-Za-z0-9_-]+:\d+:[0-9a-f]{8}$/);
	});

	test("reads a key without colons as a Tasks id", () => {
		expect(parseTaskKey("abc-123_X")).toEqual({ kind: "tasksId", tasksId: "abc-123_X" });
	});

	test.each([
		["an empty key", ""],
		["a Tasks id with invalid characters", "abc def"],
		["a location with too few parts", "SW5ib3gubWQ:12"],
		["a location with a non-numeric line", "SW5ib3gubWQ:twelve:0123abcd"],
		["a location with line zero", "SW5ib3gubWQ:0:0123abcd"],
		["a location with a malformed hash", "SW5ib3gubWQ:12:xyz"],
		["a location whose path is not base64url", "***:12:0123abcd"],
		["a location whose path is not UTF-8", "_w:12:0123abcd"],
	])("rejects %s", (_description, key) => {
		expect(parseTaskKey(key)).toBeNull();
	});
});

describe("hashLine", () => {
	test("is eight hex characters", () => {
		expect(hashLine("- [ ] Buy milk")).toMatch(/^[0-9a-f]{8}$/);
	});

	test("is stable for the same text and differs for changed text", () => {
		expect(hashLine("- [ ] Buy milk")).toBe(hashLine("- [ ] Buy milk"));
		expect(hashLine("- [x] Buy milk")).not.toBe(hashLine("- [ ] Buy milk"));
	});

	test("ignores the carriage return of a CRLF line", () => {
		expect(hashLine("- [ ] Buy milk\r")).toBe(hashLine("- [ ] Buy milk"));
	});

	test("matches the FNV-1a reference value", () => {
		expect(hashLine("a")).toBe("e40c292c");
	});
});
