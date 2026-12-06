import { TaskApiError } from "../taskApiError";
import { parseNoteTasksFields, parseTaskQuery } from "./parseTaskQuery";

describe("parseTaskQuery", () => {
	test("applies defaults to an empty query", () => {
		expect(parseTaskQuery({})).toEqual({
			statuses: [],
			tags: [],
			priorities: [],
			dateRanges: [],
			requiredDates: [],
			respectGlobalQuery: true,
			sort: [],
			fields: [],
			limit: 100,
			offset: 0,
		});
	});

	test("parses every filter", () => {
		const query = parseTaskQuery({
			status: "todo,/",
			path: "Work/",
			tag: "#work,home",
			text: "report",
			priority: "high,highest",
			dueBefore: "2026-12-31",
			dueAfter: "2026-12-01",
			scheduledOn: "2026-12-05",
			overdue: "true",
			hasDate: "due,start",
			respectGlobalQuery: "false",
			sort: "-priority,due",
			fields: "description,status",
			limit: "20",
			offset: "40",
		});

		expect(query).toEqual({
			statuses: ["todo", "/"],
			pathPrefix: "Work/",
			tags: ["#work", "home"],
			text: "report",
			priorities: ["high", "highest"],
			dateRanges: [
				{ field: "due", before: "2026-12-31", after: "2026-12-01" },
				{ field: "scheduled", on: "2026-12-05" },
			],
			overdue: true,
			requiredDates: ["due", "start"],
			respectGlobalQuery: false,
			sort: [
				{ field: "priority", descending: true },
				{ field: "due", descending: false },
			],
			fields: ["description", "status"],
			limit: 20,
			offset: 40,
		});
	});

	test("keeps the space symbol of the Todo status", () => {
		expect(parseTaskQuery({ status: " ,x" }).statuses).toEqual([" ", "x"]);
	});

	test.each([
		["an unknown parameter", { colour: "red" }],
		["a malformed date", { dueBefore: "05.12.2026" }],
		["an unknown priority", { priority: "urgent" }],
		["an unknown sort field", { sort: "colour" }],
		["an unknown date field", { hasDate: "done" }],
		["an unknown task field", { fields: "description,colour" }],
		["a limit over 1000", { limit: "1001" }],
		["a negative offset", { offset: "-1" }],
		["a non-boolean flag", { overdue: "yes" }],
		["a repeated parameter", { status: ["todo", "done"] }],
	])("rejects %s with a 400 invalid_query error", (_description, params) => {
		expect(() => parseTaskQuery(params)).toThrow(expect.objectContaining({ errorCode: 40030 }));
		expect(() => parseTaskQuery(params)).toThrow(TaskApiError);
	});
});

describe("parseNoteTasksFields", () => {
	test("returns no fields, meaning all of them, when none are asked for", () => {
		expect(parseNoteTasksFields({})).toEqual([]);
	});

	test("parses the fields to return", () => {
		expect(parseNoteTasksFields({ fields: "line,raw" })).toEqual(["line", "raw"]);
	});

	test("rejects an unknown field with a 400 invalid_query error", () => {
		expect(() => parseNoteTasksFields({ fields: "colour" })).toThrow(
			expect.objectContaining({ errorCode: 40030 }),
		);
	});
});
