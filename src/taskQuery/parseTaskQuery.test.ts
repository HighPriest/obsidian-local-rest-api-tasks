import { TaskApiError } from "../taskApiError";
import { parseNoteTasksFields, parseTaskQuery, parseTaskSummaryQuery } from "./parseTaskQuery";

const TODAY = "2026-12-05";

describe("parseTaskQuery", () => {
	test("applies defaults to an empty query", () => {
		expect(parseTaskQuery({}, TODAY)).toEqual({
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
		const query = parseTaskQuery(
			{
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
			},
			TODAY,
		);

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

	test("parses a range for every date field and happens, resolving relative dates", () => {
		const query = parseTaskQuery(
			{
				createdAfter: "-1w",
				doneOn: "yesterday",
				cancelledBefore: "2026-12-01",
				happensBefore: "+3d",
				dueOn: "today",
			},
			TODAY,
		);

		expect(query.dateRanges).toEqual([
			{ field: "due", on: "2026-12-05" },
			{ field: "created", after: "2026-11-28" },
			{ field: "done", on: "2026-12-04" },
			{ field: "cancelled", before: "2026-12-01" },
			{ field: "happens", before: "2026-12-08" },
		]);
	});

	test("takes every date field in hasDate and noDate", () => {
		const query = parseTaskQuery({ hasDate: "created,done", noDate: "cancelled" }, TODAY);

		expect(query).toMatchObject({
			requiredDates: ["created", "done"],
			absentDates: ["cancelled"],
		});
	});

	test("parses every sort key", () => {
		const query = parseTaskQuery(
			{ sort: "created,-done,cancelled,happens,status,description,-urgency" },
			TODAY,
		);

		expect(query.sort).toEqual([
			{ field: "created", descending: false },
			{ field: "done", descending: true },
			{ field: "cancelled", descending: false },
			{ field: "happens", descending: false },
			{ field: "status", descending: false },
			{ field: "description", descending: false },
			{ field: "urgency", descending: true },
		]);
	});

	test("parses the dependency filters", () => {
		expect(parseTaskQuery({ blocked: "true", blocking: "false" }, TODAY)).toMatchObject({
			blocked: true,
			blocking: false,
		});
	});

	test("keeps the space symbol of the Todo status", () => {
		expect(parseTaskQuery({ status: " ,x" }, TODAY).statuses).toEqual([" ", "x"]);
	});

	test("takes paths and headings whole, commas included, and repeated for several", () => {
		const query = parseTaskQuery(
			{
				path: ["Work, Home/", "Archive/"],
				excludePath: "Work, Home/Old/",
				heading: "Next, maybe",
			},
			TODAY,
		);

		expect(query).toMatchObject({
			pathPrefixes: ["Work, Home/", "Archive/"],
			excludedPathPrefixes: ["Work, Home/Old/"],
			headings: ["Next, maybe"],
		});
	});

	test("takes an array for a comma-separated parameter, each value whole", () => {
		expect(parseTaskQuery({ status: ["todo", "done"], tag: ["a,b"] }, TODAY)).toMatchObject({
			statuses: ["todo", "done"],
			tags: ["a,b"],
		});
	});

	test.each([
		["an unknown parameter", { colour: "red" }],
		["a malformed date", { dueBefore: "05.12.2026" }],
		["an unknown priority", { priority: "urgent" }],
		["an unknown sort field", { sort: "colour" }],
		["an unknown date field", { hasDate: "happens" }],
		["a relative date in months", { dueBefore: "+1m" }],
		["a date that is not on the calendar", { doneOn: "2026-02-30" }],
		["an unknown task field", { fields: "description,colour" }],
		["a limit over 1000", { limit: "1001" }],
		["a negative offset", { offset: "-1" }],
		["a non-boolean flag", { overdue: "yes" }],
		["a repeated single-value parameter", { text: ["report", "invoice"] }],
		["an empty path", { path: "" }],
		["a date both required and ruled out", { hasDate: "due,start", noDate: "due" }],
	])("rejects %s with a 400 invalid_query error", (_description, params) => {
		expect(() => parseTaskQuery(params, TODAY)).toThrow(
			expect.objectContaining({ errorCode: 40030 }),
		);
		expect(() => parseTaskQuery(params, TODAY)).toThrow(TaskApiError);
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

describe("parseTaskSummaryQuery", () => {
	test("parses the list filters and groupBy", () => {
		const { filter, groupBy } = parseTaskSummaryQuery(
			{ status: "todo", dueBefore: "tomorrow", groupBy: "tag" },
			TODAY,
		);

		expect(groupBy).toBe("tag");
		expect(filter).toMatchObject({
			statuses: ["todo"],
			dateRanges: [{ field: "due", before: "2026-12-06" }],
			respectGlobalQuery: true,
		});
	});

	test("leaves groupBy out when none is given", () => {
		expect(parseTaskSummaryQuery({}, TODAY).groupBy).toBeUndefined();
	});

	test.each([
		["sort", { sort: "due" }],
		["limit", { limit: "10" }],
		["offset", { offset: "10" }],
		["fields", { fields: "line" }],
		["an unknown groupBy", { groupBy: "colour" }],
		["a date both required and ruled out", { hasDate: "due", noDate: "due" }],
	])("rejects %s with a 400 invalid_query error", (_description, params) => {
		expect(() => parseTaskSummaryQuery(params, TODAY)).toThrow(
			expect.objectContaining({ errorCode: 40030 }),
		);
	});
});
