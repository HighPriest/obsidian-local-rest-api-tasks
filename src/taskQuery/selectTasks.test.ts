import { toTaskDto } from "../taskDto";
import { makeTask } from "../testing/fakeTasksPlugin";
import { NO_GLOBAL_QUERY, parseGlobalQuery } from "./globalQuery";
import { parseTaskQuery } from "./parseTaskQuery";
import { selectTasks } from "./selectTasks";

const TODAY = "2026-12-05";

function taskAt(path: string, lineNumber = 0) {
	return toTaskDto(makeTask({ taskLocation: { path, lineNumber, precedingHeader: null } }));
}

describe("selectTasks", () => {
	const tasks = [taskAt("c.md"), taskAt("a.md"), taskAt("Templates/t.md"), taskAt("b.md")];

	test("filters, sorts and pages, reporting the total before paging", () => {
		const query = parseTaskQuery({ limit: "2", offset: "1" });

		const selection = selectTasks(tasks, query, NO_GLOBAL_QUERY, TODAY);

		expect(selection.total).toBe(4);
		expect(selection.offset).toBe(1);
		expect(selection.limit).toBe(2);
		expect(selection.tasks.map((task) => task.path)).toEqual(["b.md", "c.md"]);
	});

	test("drops tasks the global query excludes and reports its ignored lines", () => {
		const globalQuery = parseGlobalQuery("path does not include Templates/\nnot done");

		const selection = selectTasks(tasks, parseTaskQuery({}), globalQuery, TODAY);

		expect(selection.tasks.map((task) => task.path)).toEqual(["a.md", "b.md", "c.md"]);
		expect(selection.ignoredGlobalQuery).toEqual(["not done"]);
	});
});
