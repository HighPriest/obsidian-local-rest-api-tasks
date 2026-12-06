import { toTaskDto, type TaskDto } from "../taskDto";
import type { TasksPluginTask } from "../tasksSource";
import { fakeDate, makeTask } from "../testing/fakeTasksPlugin";
import { compareTasks } from "./compareTasks";
import { parseTaskQuery } from "./parseTaskQuery";

const TODAY = "2026-12-05";

function task(path: string, lineNumber: number, due: string | null, priority = "3"): TaskDto {
	return toTaskDto(
		makeTask({
			taskLocation: { path, lineNumber, precedingHeader: null },
			dueDate: due === null ? null : fakeDate(due),
			priority,
		}),
	);
}

function sortedLocations(tasks: TaskDto[], sort?: string): string[] {
	const query = parseTaskQuery(sort === undefined ? {} : { sort }, TODAY);
	return [...tasks].sort(compareTasks(query.sort)).map((each) => `${each.path}:${each.line}`);
}

describe("compareTasks", () => {
	const tasks = [
		task("b.md", 0, "2026-12-03", "4"),
		task("a.md", 5, null, "1"),
		task("a.md", 1, "2026-12-01", "3"),
		task("c.md", 0, "2026-12-02", "0"),
	];

	test("orders by path, then line, by default", () => {
		expect(sortedLocations(tasks)).toEqual(["a.md:2", "a.md:6", "b.md:1", "c.md:1"]);
	});

	test("orders by due date with undated tasks last", () => {
		expect(sortedLocations(tasks, "due")).toEqual(["a.md:2", "c.md:1", "b.md:1", "a.md:6"]);
	});

	test("keeps undated tasks last when descending", () => {
		expect(sortedLocations(tasks, "-due")).toEqual(["b.md:1", "c.md:1", "a.md:2", "a.md:6"]);
	});

	test("orders by priority from lowest to highest", () => {
		expect(sortedLocations(tasks, "priority")).toEqual([
			"b.md:1",
			"a.md:2",
			"a.md:6",
			"c.md:1",
		]);
	});

	test("puts the highest priority first when descending, as Tasks sorts", () => {
		expect(sortedLocations(tasks, "-priority")).toEqual([
			"c.md:1",
			"a.md:6",
			"a.md:2",
			"b.md:1",
		]);
	});

	test("orders no priority between low and medium", () => {
		const prioritized = [
			task("a.md", 0, null, "2"),
			task("b.md", 0, null, "3"),
			task("c.md", 0, null, "4"),
		];

		expect(sortedLocations(prioritized, "priority")).toEqual(["c.md:1", "b.md:1", "a.md:1"]);
	});

	test("breaks ties with the next sort key", () => {
		const tied = [task("a.md", 0, "2026-12-02", "4"), task("b.md", 0, "2026-12-01", "4")];

		expect(sortedLocations(tied, "priority,due")).toEqual(["b.md:1", "a.md:1"]);
	});

	test("orders by done date with undated tasks last", () => {
		const doneTasks = [
			at("a.md", { doneDate: null }),
			at("b.md", { doneDate: fakeDate("2026-12-03") }),
			at("c.md", { doneDate: fakeDate("2026-12-01") }),
		];

		expect(sortedLocations(doneTasks, "done")).toEqual(["c.md:1", "b.md:1", "a.md:1"]);
		expect(sortedLocations(doneTasks, "-done")).toEqual(["b.md:1", "c.md:1", "a.md:1"]);
	});

	test("orders by happens, the earliest of due, scheduled and start", () => {
		const happening = [
			at("a.md", { dueDate: fakeDate("2026-12-09"), startDate: fakeDate("2026-12-02") }),
			at("b.md", { scheduledDate: fakeDate("2026-12-05") }),
			at("c.md", { createdDate: fakeDate("2026-12-01") }),
			at("d.md", { dueDate: fakeDate("2026-12-01") }),
		];

		expect(sortedLocations(happening, "happens")).toEqual([
			"d.md:1",
			"a.md:1",
			"b.md:1",
			"c.md:1",
		]);
	});

	test("orders by status type as Tasks does", () => {
		const statusTask = (path: string, type: string) =>
			at(path, { status: { symbol: "?", name: type, type, nextStatusSymbol: " " } });
		const byStatus = [
			statusTask("a.md", "DONE"),
			statusTask("b.md", "MYSTERY"),
			statusTask("c.md", "TODO"),
			statusTask("d.md", "CANCELLED"),
			statusTask("e.md", "IN_PROGRESS"),
			statusTask("f.md", "ON_HOLD"),
			statusTask("g.md", "NON_TASK"),
		];

		expect(sortedLocations(byStatus, "status")).toEqual([
			"e.md:1",
			"c.md:1",
			"f.md:1",
			"a.md:1",
			"d.md:1",
			"g.md:1",
			"b.md:1",
		]);
	});

	test("orders by urgency, with tasks without one last", () => {
		const urgent = [
			at("a.md", { urgency: 2.5 }),
			at("b.md", { urgency: undefined }),
			at("c.md", { urgency: 12.25 }),
			at("d.md", { urgency: 0 }),
		];

		expect(sortedLocations(urgent, "-urgency")).toEqual([
			"c.md:1",
			"a.md:1",
			"d.md:1",
			"b.md:1",
		]);
		expect(sortedLocations(urgent, "urgency")).toEqual([
			"d.md:1",
			"a.md:1",
			"c.md:1",
			"b.md:1",
		]);
	});

	test("orders by description, ignoring case", () => {
		const described = [
			at("a.md", { description: "banana" }),
			at("b.md", { description: "Apple" }),
			at("c.md", { description: "cherry" }),
		];

		expect(sortedLocations(described, "-description")).toEqual(["c.md:1", "a.md:1", "b.md:1"]);
	});
});

function at(path: string, overrides: Partial<TasksPluginTask>): TaskDto {
	return toTaskDto(
		makeTask({ taskLocation: { path, lineNumber: 0, precedingHeader: null }, ...overrides }),
	);
}
