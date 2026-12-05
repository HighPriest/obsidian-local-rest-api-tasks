import { toTaskDto, type TaskDto } from "../taskDto";
import { fakeDate, makeTask } from "../testing/fakeTasksPlugin";
import { compareTasks } from "./compareTasks";
import { parseTaskQuery } from "./parseTaskQuery";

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
	const query = parseTaskQuery(sort === undefined ? {} : { sort });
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

	test("orders by priority from highest to lowest", () => {
		expect(sortedLocations(tasks, "priority")).toEqual([
			"c.md:1",
			"a.md:6",
			"a.md:2",
			"b.md:1",
		]);
	});

	test("breaks ties with the next sort key", () => {
		const tied = [task("a.md", 0, "2026-12-02", "4"), task("b.md", 0, "2026-12-01", "4")];

		expect(sortedLocations(tied, "priority,due")).toEqual(["b.md:1", "a.md:1"]);
	});
});
