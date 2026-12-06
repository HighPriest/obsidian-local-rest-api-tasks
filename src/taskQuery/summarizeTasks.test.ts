import { toTaskDto, type TaskDto } from "../taskDto";
import type { TasksPluginTask } from "../tasksSource";
import { fakeDate, makeTask } from "../testing/fakeTasksPlugin";
import { summarizeTasks } from "./summarizeTasks";

const TODAY = "2026-12-05";

const DONE = { symbol: "x", name: "Done", type: "DONE", nextStatusSymbol: " " };

function taskIn(path: string, overrides: Partial<TasksPluginTask> = {}): TaskDto {
	return toTaskDto(
		makeTask({ taskLocation: { path, lineNumber: 0, precedingHeader: null }, ...overrides }),
	);
}

describe("summarizeTasks", () => {
	const tasks = [
		taskIn("Work/Plan.md", { dueDate: fakeDate("2026-12-04"), tags: ["#work", "#urgent"] }),
		taskIn("Work/Plan.md", { dueDate: fakeDate(TODAY), tags: ["#work"] }),
		taskIn("Home.md", { dueDate: fakeDate("2026-12-01"), status: DONE }),
		taskIn("Work/Sub/Notes.md", {
			taskLocation: { path: "Work/Sub/Notes.md", lineNumber: 0, precedingHeader: "Next" },
		}),
	];

	test("counts the tasks, the open ones, the overdue ones and those due today", () => {
		expect(summarizeTasks(tasks, undefined, TODAY)).toEqual({
			total: 4,
			open: 3,
			overdue: 1,
			dueToday: 1,
			groups: [],
		});
	});

	test("groups by status name, with the status type and symbol", () => {
		expect(summarizeTasks(tasks, "status", TODAY).groups).toEqual([
			{ key: "Todo", type: "TODO", symbol: " ", count: 3 },
			{ key: "Done", type: "DONE", symbol: "x", count: 1 },
		]);
	});

	test("counts a task once under each of its tags, and untagged tasks under null", () => {
		expect(summarizeTasks(tasks, "tag", TODAY).groups).toEqual([
			{ key: "#work", count: 2 },
			{ key: null, count: 2 },
			{ key: "#urgent", count: 1 },
		]);
	});

	test("groups by the note's folder, with / for the vault root", () => {
		expect(summarizeTasks(tasks, "folder", TODAY).groups).toEqual([
			{ key: "Work/", count: 2 },
			{ key: "/", count: 1 },
			{ key: "Work/Sub/", count: 1 },
		]);
	});

	test.each([
		[
			"path",
			[
				{ key: "Work/Plan.md", count: 2 },
				{ key: "Home.md", count: 1 },
				{ key: "Work/Sub/Notes.md", count: 1 },
			],
		],
		[
			"heading",
			[
				{ key: null, count: 3 },
				{ key: "Next", count: 1 },
			],
		],
		["priority", [{ key: "none", count: 4 }]],
	])("groups by %s, largest group first, then by key with null last", (groupBy, groups) => {
		expect(
			summarizeTasks(tasks, groupBy as "path" | "heading" | "priority", TODAY).groups,
		).toEqual(groups);
	});
});
