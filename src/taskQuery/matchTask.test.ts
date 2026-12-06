import { indexDependencies } from "../taskDependencies";
import { toTaskDto, type TaskDto } from "../taskDto";
import { fakeDate, makeTask } from "../testing/fakeTasksPlugin";
import { matchesTaskFilter } from "./matchTask";
import { parseTaskQuery } from "./parseTaskQuery";

const TODAY = "2026-12-05";

const IN_PROGRESS = {
	symbol: "/",
	name: "In Progress",
	type: "IN_PROGRESS",
	nextStatusSymbol: "x",
};
const DONE = { symbol: "x", name: "Done", type: "DONE", nextStatusSymbol: " " };

const CANCELLED = { symbol: "-", name: "Cancelled", type: "CANCELLED", nextStatusSymbol: " " };

function matches(task: TaskDto, params: Record<string, string | string[]>): boolean {
	return matchesTaskFilter(task, parseTaskQuery(params, TODAY), {
		today: TODAY,
		dependencies: indexDependencies([task]),
	});
}

describe("matchesTaskFilter", () => {
	const todo = toTaskDto(makeTask());
	const inProgress = toTaskDto(makeTask({ status: IN_PROGRESS }));

	test("matches every task when the query has no filters", () => {
		expect(matches(todo, {})).toBe(true);
	});

	test.each([
		["type", "in_progress"],
		["symbol", "/"],
		["name", "In Progress"],
	])("matches status by %s", (_kind, status) => {
		expect(matches(inProgress, { status })).toBe(true);
		expect(matches(todo, { status })).toBe(false);
	});

	test("matches any status of a list", () => {
		expect(matches(todo, { status: "done,todo" })).toBe(true);
	});

	test("matches the path by prefix", () => {
		const task = toTaskDto(
			makeTask({
				taskLocation: { path: "Work/Q4.md", lineNumber: 0, precedingHeader: null },
			}),
		);

		expect(matches(task, { path: "Work/" })).toBe(true);
		expect(matches(task, { path: "Q4" })).toBe(false);
	});

	test.each([
		["the exact tag", "#work"],
		["the tag without #", "work"],
		["the tag in another case", "#Work"],
		["a parent of a nested tag", "#project"],
	])("matches %s", (_description, tag) => {
		const task = toTaskDto(makeTask({ tags: ["#work", "#project/alpha"] }));

		expect(matches(task, { tag })).toBe(true);
	});

	test("does not match a tag that only shares a prefix", () => {
		const task = toTaskDto(makeTask({ tags: ["#workshop"] }));

		expect(matches(task, { tag: "work" })).toBe(false);
	});

	test("matches text in the description regardless of case", () => {
		const task = toTaskDto(makeTask({ description: "Write the Q4 Report" }));

		expect(matches(task, { text: "q4 report" })).toBe(true);
		expect(matches(task, { text: "invoice" })).toBe(false);
	});

	test("matches priority by name", () => {
		const task = toTaskDto(makeTask({ priority: "1" }));

		expect(matches(task, { priority: "high,highest" })).toBe(true);
		expect(matches(task, { priority: "low" })).toBe(false);
	});

	describe("date ranges", () => {
		const dueOnFifth = toTaskDto(makeTask({ dueDate: fakeDate("2026-12-05") }));

		test.each([
			[{ dueBefore: "2026-12-06" }, true],
			[{ dueBefore: "2026-12-05" }, false],
			[{ dueAfter: "2026-12-04" }, true],
			[{ dueAfter: "2026-12-05" }, false],
			[{ dueOn: "2026-12-05" }, true],
			[{ dueOn: "2026-12-06" }, false],
			[{ dueAfter: "2026-12-01", dueBefore: "2026-12-10" }, true],
		])("%o matches a task due 2026-12-05: %s", (params, expected) => {
			expect(matches(dueOnFifth, params)).toBe(expected);
		});

		test("never match a task without that date", () => {
			expect(matches(todo, { dueBefore: "2099-01-01" })).toBe(false);
		});

		test("match the done, created and cancelled dates", () => {
			const task = toTaskDto(
				makeTask({
					doneDate: fakeDate("2026-12-04"),
					createdDate: fakeDate("2026-11-20"),
					cancelledDate: null,
				}),
			);

			expect(matches(task, { doneOn: "yesterday", createdBefore: "-1w" })).toBe(true);
			expect(matches(task, { doneAfter: "today" })).toBe(false);
			expect(matches(task, { cancelledBefore: "2099-01-01" })).toBe(false);
		});

		test("happens matches when any of due, scheduled or start is in range", () => {
			const task = toTaskDto(
				makeTask({
					startDate: fakeDate("2026-12-01"),
					scheduledDate: fakeDate("2026-12-10"),
					createdDate: fakeDate("2026-12-07"),
				}),
			);

			expect(matches(task, { happensOn: "2026-12-10" })).toBe(true);
			expect(matches(task, { happensBefore: "2026-12-02" })).toBe(true);
			expect(matches(task, { happensAfter: "2026-12-11" })).toBe(false);
			expect(matches(task, { happensOn: "2026-12-07" })).toBe(false);
			expect(matches(todo, { happensBefore: "2099-01-01" })).toBe(false);
		});
	});

	describe("overdue", () => {
		const dueYesterday = makeTask({ dueDate: fakeDate("2026-12-04") });

		test("matches an open task due before today", () => {
			expect(matches(toTaskDto(dueYesterday), { overdue: "true" })).toBe(true);
		});

		test.each([
			["due today", makeTask({ dueDate: fakeDate(TODAY) })],
			["without a due date", makeTask()],
			["already done", makeTask({ ...dueYesterday, status: DONE })],
		])("does not match a task %s", (_description, task) => {
			expect(matches(toTaskDto(task), { overdue: "true" })).toBe(false);
		});

		test("overdue=false excludes overdue tasks", () => {
			expect(matches(toTaskDto(dueYesterday), { overdue: "false" })).toBe(false);
			expect(matches(todo, { overdue: "false" })).toBe(true);
		});
	});

	test("hasDate requires every listed date", () => {
		const task = toTaskDto(makeTask({ dueDate: fakeDate(TODAY) }));

		expect(matches(task, { hasDate: "due" })).toBe(true);
		expect(matches(task, { hasDate: "due,scheduled" })).toBe(false);
	});

	test("noDate rules out every listed date", () => {
		const task = toTaskDto(makeTask({ dueDate: fakeDate(TODAY) }));

		expect(matches(task, { noDate: "scheduled,start" })).toBe(true);
		expect(matches(task, { noDate: "due" })).toBe(false);
	});

	describe("open", () => {
		const done = toTaskDto(makeTask({ status: DONE }));
		const cancelled = toTaskDto(makeTask({ status: CANCELLED }));

		test("open=true keeps todo and in progress tasks", () => {
			expect(
				[todo, inProgress, done, cancelled].map((task) => matches(task, { open: "true" })),
			).toEqual([true, true, false, false]);
		});

		test("open=false keeps done and cancelled tasks", () => {
			expect(
				[todo, inProgress, done, cancelled].map((task) => matches(task, { open: "false" })),
			).toEqual([false, false, true, true]);
		});
	});

	describe("exclusions", () => {
		test.each([
			["type", "in_progress"],
			["symbol", "/"],
			["name", "in progress"],
		])("excludeStatus drops a status given by %s", (_kind, status) => {
			expect(matches(inProgress, { excludeStatus: status })).toBe(false);
			expect(matches(todo, { excludeStatus: status })).toBe(true);
		});

		test("excludeStatus narrows a status filter", () => {
			const params = { status: "todo,in_progress", excludeStatus: "/" };

			expect(matches(todo, params)).toBe(true);
			expect(matches(inProgress, params)).toBe(false);
		});

		test("excludeTag drops a task with the tag or a tag nested under it", () => {
			const nested = toTaskDto(makeTask({ tags: ["#project/alpha"] }));

			expect(matches(nested, { excludeTag: "project" })).toBe(false);
			expect(matches(nested, { excludeTag: "#work" })).toBe(true);
		});

		test("excludePath drops a task under any listed prefix", () => {
			const task = toTaskDto(
				makeTask({
					taskLocation: { path: "Archive/2025.md", lineNumber: 0, precedingHeader: null },
				}),
			);

			expect(matches(task, { excludePath: ["Templates/", "Archive/"] })).toBe(false);
			expect(matches(task, { excludePath: "Templates/" })).toBe(true);
		});
	});

	test("matches any of several path prefixes", () => {
		const task = toTaskDto(
			makeTask({
				taskLocation: { path: "Home/Garden.md", lineNumber: 0, precedingHeader: null },
			}),
		);

		expect(matches(task, { path: ["Work/", "Home/"] })).toBe(true);
		expect(matches(task, { path: ["Work/", "Archive/"] })).toBe(false);
	});

	test("matches the heading exactly, regardless of case", () => {
		const task = toTaskDto(
			makeTask({
				taskLocation: { path: "a.md", lineNumber: 0, precedingHeader: "Next, maybe" },
			}),
		);

		expect(matches(task, { heading: "next, MAYBE" })).toBe(true);
		expect(matches(task, { heading: ["Done", "Next, maybe"] })).toBe(true);
		expect(matches(task, { heading: "Next" })).toBe(false);
		expect(matches(todo, { heading: "Next, maybe" })).toBe(false);
	});

	test("recurring matches tasks with or without a recurrence", () => {
		const weekly = toTaskDto(makeTask({ recurrence: { toText: () => "every week" } }));

		expect(matches(weekly, { recurring: "true" })).toBe(true);
		expect(matches(todo, { recurring: "true" })).toBe(false);
		expect(matches(todo, { recurring: "false" })).toBe(true);
	});
});
