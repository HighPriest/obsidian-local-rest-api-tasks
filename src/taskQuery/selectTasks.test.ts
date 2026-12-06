import { toTaskDto } from "../taskDto";
import type { TasksPluginTask } from "../tasksSource";
import { makeTask } from "../testing/fakeTasksPlugin";
import { NO_GLOBAL_QUERY, parseGlobalQuery } from "./globalQuery";
import { parseTaskQuery } from "./parseTaskQuery";
import { selectTasks } from "./selectTasks";

const TODAY = "2026-12-05";

function taskAt(path: string, lineNumber = 0) {
	return toTaskDto(makeTask({ taskLocation: { path, lineNumber, precedingHeader: null } }));
}

function dependencyTask(path: string, overrides: Partial<TasksPluginTask> = {}) {
	return toTaskDto(
		makeTask({ taskLocation: { path, lineNumber: 0, precedingHeader: null }, ...overrides }),
	);
}

describe("selectTasks", () => {
	const tasks = [taskAt("c.md"), taskAt("a.md"), taskAt("Templates/t.md"), taskAt("b.md")];

	test("filters, sorts and pages, reporting the total before paging", () => {
		const query = parseTaskQuery({ limit: "2", offset: "1" }, TODAY);

		const selection = selectTasks(tasks, query, NO_GLOBAL_QUERY, TODAY);

		expect(selection.total).toBe(4);
		expect(selection.offset).toBe(1);
		expect(selection.limit).toBe(2);
		expect(selection.tasks.map((task) => task.path)).toEqual(["b.md", "c.md"]);
	});

	test("drops tasks the global query excludes and reports its ignored lines", () => {
		const globalQuery = parseGlobalQuery("path does not include Templates/\nnot done");

		const selection = selectTasks(tasks, parseTaskQuery({}, TODAY), globalQuery, TODAY);

		expect(selection.tasks.map((task) => task.path)).toEqual(["a.md", "b.md", "c.md"]);
		expect(selection.ignoredGlobalQuery).toEqual(["not done"]);
	});

	test("points nextOffset at the next page, and at nothing after the last", () => {
		const firstPage = selectTasks(
			tasks,
			parseTaskQuery({ limit: "3" }, TODAY),
			NO_GLOBAL_QUERY,
			TODAY,
		);
		const lastPage = selectTasks(
			tasks,
			parseTaskQuery({ limit: "3", offset: "3" }, TODAY),
			NO_GLOBAL_QUERY,
			TODAY,
		);

		expect(firstPage).toMatchObject({ nextOffset: 3, truncated: false });
		expect(lastPage).toMatchObject({ nextOffset: null, truncated: false });
	});

	describe("dependencies", () => {
		const blocker = dependencyTask("Templates/blocker.md", { id: "blk" });
		const waiting = dependencyTask("waiting.md", { dependsOn: ["blk"] });
		const free = dependencyTask("free.md");
		const dependencyTasks = [blocker, waiting, free];
		const select = (params: Record<string, string>) =>
			selectTasks(
				dependencyTasks,
				parseTaskQuery({ ...params, respectGlobalQuery: "false" }, TODAY),
				NO_GLOBAL_QUERY,
				TODAY,
			).tasks.map((task) => task.path);

		test("blocked keeps the tasks waiting on an open task, or the others", () => {
			expect(select({ blocked: "true" })).toEqual(["waiting.md"]);
			expect(select({ blocked: "false" })).toEqual(["free.md", "Templates/blocker.md"]);
		});

		test("blocking keeps the tasks an open task waits on, or the others", () => {
			expect(select({ blocking: "true" })).toEqual(["Templates/blocker.md"]);
			expect(select({ blocking: "false" })).toEqual(["free.md", "waiting.md"]);
		});

		test("counts a blocker the global query hides", () => {
			const globalQuery = parseGlobalQuery("path does not include Templates/");
			const query = parseTaskQuery({ blocked: "true" }, TODAY);

			const selection = selectTasks(dependencyTasks, query, globalQuery, TODAY);

			expect(selection.tasks.map((task) => task.path)).toEqual(["waiting.md"]);
		});
	});

	test("returns only the fields asked for", () => {
		const query = parseTaskQuery({ fields: "path", limit: "1" }, TODAY);

		const selection = selectTasks(tasks, query, NO_GLOBAL_QUERY, TODAY);

		expect(selection.tasks).toEqual([{ id: expect.any(String), path: "a.md" }]);
	});
});
