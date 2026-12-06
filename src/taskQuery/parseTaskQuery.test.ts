import { TaskApiError } from "../taskApiError";
import { parseNoteTasksFields, parseTaskQuery } from "./parseTaskQuery";

describe("parseTaskQuery", () => {
	test("applies defaults to an empty query", () => {
		expect(parseTaskQuery({})).toEqual({
			statuses: [],
			excludedStatuses: [],
			pathPrefixes: [],
			excludedPathPrefixes: [],
			tags: [],
			excludedTags: [],
			headings: [],
			priorities: [],
			dateRanges: [],
			requiredDates: [],
			absentDates: [],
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
			excludeStatus: "cancelled",
			open: "true",
			path: "Work/",
			excludePath: "Work/Archive/",
			tag: "#work,home",
			excludeTag: "someday",
			heading: "Next",
			recurring: "false",
			text: "report",
			priority: "high,highest",
			dueBefore: "2026-12-31",
			dueAfter: "2026-12-01",
			scheduledOn: "2026-12-05",
			overdue: "true",
			hasDate: "due,start",
			noDate: "scheduled",
			respectGlobalQuery: "false",
			sort: "-priority,due",
			fields: "description,status",
			limit: "20",
			offset: "40",
		});

		expect(query).toEqual({
			statuses: ["todo", "/"],
			excludedStatuses: ["cancelled"],
			open: true,
			pathPrefixes: ["Work/"],
			excludedPathPrefixes: ["Work/Archive/"],
			tags: ["#work", "home"],
			excludedTags: ["someday"],
			headings: ["Next"],
			recurring: false,
			text: "report",
			priorities: ["high", "highest"],
			dateRanges: [
				{ field: "due", before: "2026-12-31", after: "2026-12-01" },
				{ field: "scheduled", on: "2026-12-05" },
			],
			overdue: true,
			requiredDates: ["due", "start"],
			absentDates: ["scheduled"],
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

	test("takes paths and headings whole, commas included, and repeated for several", () => {
		const query = parseTaskQuery({
			path: ["Work, Home/", "Archive/"],
			excludePath: "Work, Home/Old/",
			heading: "Next, maybe",
		});

		expect(query).toMatchObject({
			pathPrefixes: ["Work, Home/", "Archive/"],
			excludedPathPrefixes: ["Work, Home/Old/"],
			headings: ["Next, maybe"],
		});
	});

	test("takes an array for a comma-separated parameter, each value whole", () => {
		expect(parseTaskQuery({ status: ["todo", "done"], tag: ["a,b"] })).toMatchObject({
			statuses: ["todo", "done"],
			tags: ["a,b"],
		});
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
		["a repeated single-value parameter", { text: ["report", "invoice"] }],
		["an empty path", { path: "" }],
		["a date both required and ruled out", { hasDate: "due,start", noDate: "due" }],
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
