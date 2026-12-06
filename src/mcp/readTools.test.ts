import { App } from "obsidian";

import { encodeTaskId } from "../taskId";
import type { TasksPluginTask } from "../tasksSource";
import { FakeHost } from "../testing/fakeHost";
import { fakeDate, FakeTasksPlugin, makeTask, TODO_STATUS } from "../testing/fakeTasksPlugin";
import { callTool, errorText, toolError } from "../testing/mcpTools";
import { addNote } from "../testing/mockVault";
import { makeContext } from "../testing/testContext";
import { RESULT_CHARACTER_BUDGET } from "./fitToBudget";
import {
	GET_TASK_TOOL,
	LIST_STATUSES_TOOL,
	LIST_TASKS_TOOL,
	registerReadTools,
	SUMMARIZE_TASKS_TOOL,
} from "./readTools";

interface TestSetup {
	host: FakeHost;
	tasksPlugin: FakeTasksPlugin;
}

function setUp(tasks: TasksPluginTask[] = []): TestSetup {
	const app = new App();
	addNote(app, "Inbox.md");
	const tasksPlugin = new FakeTasksPlugin();
	tasksPlugin.tasks = tasks;
	tasksPlugin.install(app);

	const host = new FakeHost(app);
	registerReadTools(host.api, makeContext(app));
	return { host, tasksPlugin };
}

function taskAt(lineNumber: number, overrides: Partial<TasksPluginTask> = {}): TasksPluginTask {
	return makeTask({
		taskLocation: { path: "Inbox.md", lineNumber, precedingHeader: null },
		originalMarkdown: `- [ ] Task on line ${lineNumber + 1}`,
		...overrides,
	});
}

describe("registerReadTools", () => {
	test("registers four read-only tools", () => {
		const { host } = setUp();

		expect(host.tools.map((tool) => tool.name)).toEqual([
			LIST_TASKS_TOOL,
			SUMMARIZE_TASKS_TOOL,
			GET_TASK_TOOL,
			LIST_STATUSES_TOOL,
		]);
		for (const tool of host.tools) {
			expect(tool.annotations).toMatchObject({ readOnlyHint: true, openWorldHint: false });
		}
	});
});

describe("task_list", () => {
	test("applies typed arguments the way the REST query parameters do", async () => {
		const dueYesterday = taskAt(0, { dueDate: fakeDate("2026-12-04"), priority: "1" });
		const dueLater = taskAt(1, { dueDate: fakeDate("2026-12-20"), priority: "1" });
		const lowPriority = taskAt(2, { dueDate: fakeDate("2026-12-01"), priority: "4" });
		const { host } = setUp([dueYesterday, dueLater, lowPriority]);

		const { result, body } = await callTool(host, LIST_TASKS_TOOL, {
			priority: ["high", "highest"],
			overdue: true,
			status: ["todo"],
			limit: 10,
		});

		expect(result.isError).toBeUndefined();
		expect(body).toMatchObject({ total: 1, limit: 10, tasks: [{ line: 1 }] });
	});

	test("takes path and heading arrays whole, commas included", async () => {
		const inFolder = taskAt(0, {
			taskLocation: {
				path: "Work, Home/Plan.md",
				lineNumber: 0,
				precedingHeader: "Next, maybe",
			},
		});
		const elsewhere = taskAt(1, { status: { ...TODO_STATUS }, tags: ["#someday"] });
		const { host } = setUp([inFolder, elsewhere]);

		const byPath = await callTool(host, LIST_TASKS_TOOL, {
			path: ["Archive/", "Work, Home/"],
			heading: ["Done", "Next, maybe"],
		});
		const byExclusion = await callTool(host, LIST_TASKS_TOOL, {
			open: true,
			excludeTag: ["someday"],
			excludePath: ["Archive/"],
		});

		expect(byPath.body).toMatchObject({ total: 1, tasks: [{ path: "Work, Home/Plan.md" }] });
		expect(byExclusion.body).toMatchObject({ total: 1, tasks: [{ line: 1 }] });
	});

	test("answers compact JSON", async () => {
		const { host } = setUp([taskAt(0)]);

		const { result } = await callTool(host, LIST_TASKS_TOOL);

		expect(errorText(result)).not.toContain("\n");
	});

	test("pages 25 tasks at a time unless given a limit", async () => {
		const { host } = setUp(Array.from({ length: 300 }, (_, line) => taskAt(line)));

		const defaultPage = await callTool(host, LIST_TASKS_TOOL);
		const widerPage = await callTool(host, LIST_TASKS_TOOL, { limit: 40 });

		expect(defaultPage.body).toMatchObject({ limit: 25, nextOffset: 25, truncated: false });
		expect((defaultPage.body as { tasks: unknown[] }).tasks).toHaveLength(25);
		expect((widerPage.body as { tasks: unknown[] }).tasks).toHaveLength(40);
	});

	test("cuts a page to the result budget, and nextOffset reaches every task once", async () => {
		const longDescription = "Long task ".repeat(100);
		const tasks = Array.from({ length: 300 }, (_, line) =>
			taskAt(line, { description: longDescription }),
		);
		const { host } = setUp(tasks);

		const seenLines: number[] = [];
		let offset: number | null = 0;
		while (offset !== null) {
			const { result, body } = await callTool(host, LIST_TASKS_TOOL, { limit: 1000, offset });
			const page = body as { nextOffset: number | null; tasks: { line: number }[] };
			expect(errorText(result).length).toBeLessThanOrEqual(RESULT_CHARACTER_BUDGET);
			seenLines.push(...page.tasks.map((task) => task.line));
			offset = page.nextOffset;
		}

		expect(seenLines).toEqual(Array.from({ length: 300 }, (_, index) => index + 1));
	});

	test("returns only the fields asked for", async () => {
		const { host } = setUp([taskAt(0)]);

		const { body } = await callTool(host, LIST_TASKS_TOOL, { fields: ["line"] });

		expect((body as { tasks: unknown[] }).tasks).toEqual([{ id: expect.any(String), line: 1 }]);
	});

	test("reports invalid arguments as a tool error", async () => {
		const { host } = setUp();

		const { result } = await callTool(host, LIST_TASKS_TOOL, { dueBefore: "next week" });

		expect(result.isError).toBe(true);
		expect(toolError(result)).toEqual({
			message: expect.stringMatching(/^dueBefore: must be YYYY-MM-DD, today/),
			errorCode: 40030,
		});
	});

	test("reports a cold Tasks cache as a tool error", async () => {
		const { host, tasksPlugin } = setUp();
		tasksPlugin.cacheState = "Cold";

		const { result } = await callTool(host, LIST_TASKS_TOOL);

		expect(result.isError).toBe(true);
		expect(toolError(result)).toEqual({
			message: "The Tasks plugin is still indexing the vault.",
			errorCode: 50331,
		});
	});
});

describe("task_get", () => {
	test("returns the task with its context", async () => {
		const { host } = setUp([taskAt(3)]);

		const { body } = await callTool(host, GET_TASK_TOOL, {
			id: encodeTaskId("Inbox.md", 4, "- [ ] Task on line 4"),
		});

		expect(body).toMatchObject({ line: 4, parentTask: null, childTasks: [] });
	});

	test("cuts child tasks to the result budget", async () => {
		const longDescription = "Long task ".repeat(100);
		const children = Array.from({ length: 100 }, (_, index) =>
			taskAt(index + 1, { description: longDescription }),
		);
		const parent = taskAt(0, { children });
		const { host } = setUp([parent, ...children]);

		const { result, body } = await callTool(host, GET_TASK_TOOL, {
			id: encodeTaskId("Inbox.md", 1, "- [ ] Task on line 1"),
		});

		expect(errorText(result).length).toBeLessThanOrEqual(RESULT_CHARACTER_BUDGET);
		expect(body).toMatchObject({ line: 1, truncated: true });
	});

	test("reports an unknown Tasks id as a tool error", async () => {
		const { host } = setUp([taskAt(0)]);

		const { result } = await callTool(host, GET_TASK_TOOL, { id: "missing" });

		expect(result.isError).toBe(true);
		expect(toolError(result)).toEqual({
			message: 'No task has the Tasks id "missing".',
			errorCode: 40431,
		});
	});
});

describe("task_summary", () => {
	test("counts and groups tasks with typed filter arguments", async () => {
		const { host } = setUp([
			taskAt(0, { priority: "1" }),
			taskAt(1),
			taskAt(2, { priority: "1" }),
		]);

		const { body } = await callTool(host, SUMMARIZE_TASKS_TOOL, {
			open: true,
			groupBy: "priority",
		});

		expect(body).toMatchObject({
			total: 3,
			groups: [
				{ key: "high", count: 2 },
				{ key: "none", count: 1 },
			],
		});
	});

	test("cuts the smallest groups to fit the result budget", async () => {
		const tasks = Array.from({ length: 3000 }, (_, line) =>
			taskAt(line, {
				taskLocation: {
					path: `Notes/${"long folder name ".repeat(3)}${line}.md`,
					lineNumber: 0,
					precedingHeader: null,
				},
			}),
		);
		const { host } = setUp(tasks);

		const { result, body } = await callTool(host, SUMMARIZE_TASKS_TOOL, { groupBy: "path" });

		expect(errorText(result).length).toBeLessThanOrEqual(RESULT_CHARACTER_BUDGET);
		expect(body).toMatchObject({ total: 3000, truncated: true });
	});
});

describe("task_status_list", () => {
	test("lists the configured statuses", async () => {
		const { host } = setUp();

		const { body } = await callTool(host, LIST_STATUSES_TOOL);

		expect(body).toEqual({
			statuses: [
				{ symbol: " ", name: "Todo", type: "TODO", nextSymbol: "x" },
				{ symbol: "x", name: "Done", type: "DONE", nextSymbol: " " },
			],
		});
	});
});
